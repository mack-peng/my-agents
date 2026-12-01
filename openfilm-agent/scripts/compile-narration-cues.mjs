#!/usr/bin/env node
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';

const argumentsList = process.argv.slice(2);
const check = argumentsList.includes('--check');
const folders = argumentsList.filter(argument => argument !== '--check');
if (folders.length !== 1 || folders[0].startsWith('-')) {
  console.error('Usage: node compile-narration-cues.mjs <film-directory> [--check]');
  process.exit(2);
}

const project = resolve(folders[0]);
const outputs = new Map();
const events = Object.create(null);
const eventPages = new Map();
const pages = new Map();

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function localFile(file) {
  const filename = resolve(project, decodeURIComponent(file));
  requireValue(filename.startsWith(project + sep), `File is outside the project: ${file}`);
  return filename;
}

function readClip(element, id, type, requireOut) {
  requireValue(element?.type === type && element.attrs.src, `Missing ${type} clip: ${id}`);
  const {src, at = '0', speed = '1'} = element.attrs;
  const [file, fragment] = src.split('#');
  requireValue(!fragment || /^t=\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?)?$/.test(fragment), `Invalid media trim: ${id}`);
  const [start = 0, end = Infinity] = fragment ? fragment.slice(2).split(',').map(Number) : [];
  const time = Number(at);
  const rate = Number(speed);
  requireValue(Number.isFinite(time) && time >= 0 && Number.isFinite(rate) && rate > 0,
    `Invalid start or speed: ${id}`);
  requireValue(start < end && (!requireOut || Number.isFinite(end)), `Invalid source range: ${id}`);
  const filename = localFile(file);
  requireValue(existsSync(filename), `Missing file: ${file}`);
  return {filename, time, rate, start, end};
}

function timestamp(milliseconds) {
  const whole = Math.floor(milliseconds / 1000);
  const components = [
    Math.floor(whole / 3600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  ];
  return components.map(value => String(value).padStart(2, '0')).join(':') +
    '.' + String(milliseconds % 1000).padStart(3, '0');
}

try {
  const {clips} = JSON.parse(readFileSync(resolve(project, 'preproduction/narration-cues.json'), 'utf8'));
  requireValue(Array.isArray(clips) && clips.length > 0, 'The cue file needs at least one narration clip.');

  const html = readFileSync(resolve(project, 'film.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const elements = new Map();
  for (const [, type, body] of html.matchAll(/<(audio|iframe)\b([^>]*)>/g)) {
    const attrs = Object.fromEntries(
      Array.from(body.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
        ([, name, doubleQuoted, singleQuoted]) => [name, doubleQuoted ?? singleQuoted])
    );
    if (!attrs.id) continue;
    requireValue(!elements.has(attrs.id), `Duplicate clip ID: ${attrs.id}`);
    elements.set(attrs.id, {type, attrs});
  }

  for (const {voice, scene, captions} of clips) {
    const audio = readClip(elements.get(voice), voice, 'audio', false);
    const page = readClip(elements.get(scene), scene, 'iframe', true);
    const extension = extname(audio.filename);
    requireValue(extension, `Voice has no media extension: ${voice}`);
    const vttFile = audio.filename.slice(0, -extension.length) + '.vtt';
    requireValue(!outputs.has(vttFile), `Duplicate narration source: ${voice}`);
    requireValue(Array.isArray(captions) && captions.length > 0, `Missing subtitles: ${voice}`);
    if (!pages.has(page.filename)) pages.set(page.filename, readFileSync(page.filename, 'utf8'));

    const blocks = ['WEBVTT'];
    let previousEndMs = Math.round(audio.start * 1000);
    for (const {endMs, words} of captions) {
      requireValue(Array.isArray(words) && words.length > 0 && Number.isInteger(endMs),
        `Invalid subtitle entry: ${voice}`);
      const startMs = words[0][0];
      requireValue(startMs >= previousEndMs && endMs > startMs && endMs <= Math.round(audio.end * 1000),
        `Overlapping or out-of-range subtitle: ${voice} at ${startMs} ms`);
      let previousWordMs = startMs - 1;
      let line = '';

      for (const [index, [atMs, text, anchor]] of words.entries()) {
        requireValue(Number.isInteger(atMs) && atMs > previousWordMs && atMs < endMs,
          `Invalid word time: ${voice} at ${atMs} ms`);
        requireValue(typeof text === 'string' && text.trim() && !/[<>\r\n]/.test(text),
          `Invalid subtitle text: ${voice} at ${atMs} ms`);
        line += (index > 0 ? `<${timestamp(atMs)}>` : '') + text;
        previousWordMs = atMs;
        if (!anchor) continue;
        requireValue(/^[a-z][a-z0-9-]*$/.test(anchor) && !(anchor in events), `Invalid or duplicate anchor: ${anchor}`);
        const filmTime = audio.time + (atMs / 1000 - audio.start) / audio.rate;
        const pageTime = page.start + (filmTime - page.time) * page.rate;
        requireValue(pageTime >= page.start && pageTime < page.end, `Anchor outside its scene: ${anchor}`);
        events[anchor] = Number(pageTime.toFixed(6));
        eventPages.set(anchor, page.filename);
      }
      blocks.push(`${timestamp(startMs)} --> ${timestamp(endMs)}\n${line}`);
      previousEndMs = endMs;
    }
    outputs.set(vttFile, blocks.join('\n\n') + '\n');
  }

  const usedAnchors = new Set();
  for (const [file, markup] of pages) {
    for (const [, anchor] of markup.matchAll(/\bdata-cue\s*=\s*["']([a-z0-9-]+)["']/g)) {
      requireValue(eventPages.get(anchor) === file, `Unknown anchor for ${file.slice(project.length + 1)}: ${anchor}`);
      usedAnchors.add(anchor);
    }
  }
  for (const anchor of eventPages.keys()) {
    requireValue(usedAnchors.has(anchor), `No scene element uses anchor: ${anchor}`);
  }

  outputs.set(resolve(project, 'narration-cues.js'),
    '// Generated by compile-narration-cues.mjs. Edit preproduction/narration-cues.json.\n' +
    `window.narrationCues = ${JSON.stringify(events, null, 2)};\n`);

  for (const [file, content] of outputs) {
    if (existsSync(file) && readFileSync(file, 'utf8') === content) continue;
    requireValue(!check, `Outdated cue output: ${file.slice(project.length + 1)}`);
    const temporary = resolve(dirname(file), `.narration-cues-${process.pid}.tmp`);
    writeFileSync(temporary, content);
    renameSync(temporary, file);
  }
  console.log(`${clips.length} narration clips, ${eventPages.size} visual anchors ${check ? 'verified' : 'compiled'}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
