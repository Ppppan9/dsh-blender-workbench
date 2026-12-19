/** Inline SVG icons (16px grid, 1.5 stroke) shared by the workbench surfaces. */
import { h } from './runtime.js'

const base = {
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
}

function svg(size, children, extra) {
  return h('svg', { ...base, width: size, height: size, ...(extra || {}) }, children)
}

/** The workbench mark: an isometric desk-lamp silhouette. */
export function LampMark({ size = 18, strokeWidth = 1.4 }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    h('path', { d: 'M4.6 20.6h8.2' }),
    h('path', { d: 'M8.8 20.6v-3.4' }),
    h('path', { d: 'M8.8 17.2c0-3 1.9-4.5 4.1-5.4', opacity: '0.55' }),
    h('path', { d: 'M13 11.8 15.9 5l5.4 3-2.2 6.8-6.1-3Z', fill: 'currentColor', fillOpacity: '0.16' }),
    h('path', { d: 'M11.9 8.3 16.4 11' }),
    h('circle', { cx: '14.3', cy: '16.1', r: '1.35' }),
    h('path', { d: 'M14.3 18.6v1.9' }),
  )
}

export function IconFile({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'p', d: 'M9.2 1.8H4.4a1.2 1.2 0 0 0-1.2 1.2v10a1.2 1.2 0 0 0 1.2 1.2h7.2a1.2 1.2 0 0 0 1.2-1.2V5.4L9.2 1.8Z' }),
    h('path', { key: 'f', d: 'M9.1 1.9v3.6h3.6' }),
  ])
}
export function IconFolder({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'p', d: 'M1.8 4.3a1.2 1.2 0 0 1 1.2-1.2h3l1.4 1.6h5.6a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H3a1.2 1.2 0 0 1-1.2-1.2V4.3Z' }),
  ])
}
export function IconSave({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M2.4 2.4h8.4l2.8 2.8v8.4H2.4V2.4Z' }),
    h('path', { key: 'b', d: 'M5 2.6v3.6h5V2.6' }),
    h('path', { key: 'c', d: 'M5 13.4V9.2h6v4.2' }),
  ])
}
export function IconDownload({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M8 2.2v7.6' }),
    h('path', { key: 'b', d: 'm5.2 7.4 2.8 2.8 2.8-2.8' }),
    h('path', { key: 'c', d: 'M2.6 11.4v1.6a1.2 1.2 0 0 0 1.2 1.2h8.4a1.2 1.2 0 0 0 1.2-1.2v-1.6' }),
  ])
}
export function IconChevron({ size = 12, open = false }) {
  return svg(size, [h('path', { d: open ? 'm4 9.6 4-4 4 4' : 'm4 6.4 4 4 4-4' })])
}
export function IconCube({ size = 16 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M8 1.7 13.8 5v6L8 14.3 2.2 11V5L8 1.7Z' }),
    h('path', { key: 'b', d: 'M2.4 5.1 8 8.4l5.6-3.3' }),
    h('path', { key: 'c', d: 'M8 8.4v5.8' }),
  ])
}
export function IconSliders({ size = 16 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M2.4 4.4h6.2M11.8 4.4h1.8M2.4 8h2M7.6 8h6' }),
    h('circle', { key: 'b', cx: '10.2', cy: '4.4', r: '1.5' }),
    h('circle', { key: 'b2', cx: '6', cy: '8', r: '1.5' }),
    h('path', { key: 'c', d: 'M2.4 11.6h6.2M11.8 11.6h1.8' }),
    h('circle', { key: 'd', cx: '10.2', cy: '11.6', r: '1.5' }),
  ])
}
export function IconCode({ size = 16 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M5.6 3.8 1.9 8l3.7 4.2' }),
    h('path', { key: 'b', d: 'M10.4 3.8 14.1 8l-3.7 4.2' }),
    h('path', { key: 'c', d: 'M9.1 2.2 6.9 13.8' }),
  ])
}
export function IconClose({ size = 14 }) {
  return svg(size, [h('path', { d: 'm3.6 3.6 8.8 8.8M12.4 3.6 3.6 12.4' })])
}
export function IconCheck({ size = 14 }) {
  return svg(size, [h('path', { d: 'm2.8 8.3 3.2 3.2 7.2-7' })])
}
export function IconAlert({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M8 2.6 14.6 13H1.4L8 2.6Z' }),
    h('path', { key: 'b', d: 'M8 6.4v3.2' }),
    h('circle', { key: 'c', cx: '8', cy: '11.2', r: '.55', fill: 'currentColor', stroke: 'none' }),
  ])
}
export function IconInfo({ size = 14 }) {
  return svg(size, [
    h('circle', { key: 'a', cx: '8', cy: '8', r: '5.9' }),
    h('path', { key: 'b', d: 'M8 7.2v3.6' }),
    h('circle', { key: 'c', cx: '8', cy: '5.1', r: '.55', fill: 'currentColor', stroke: 'none' }),
  ])
}
export function IconRefresh({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M13.2 8a5.2 5.2 0 1 1-1.5-3.6' }),
    h('path', { key: 'b', d: 'M13.5 2.2v2.9h-2.9' }),
  ])
}
export function IconSparkle({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M8 1.6c.5 3.5 1.4 4.4 4.8 4.9-3.4.5-4.3 1.4-4.8 4.9-.5-3.5-1.4-4.4-4.8-4.9C6.6 6 7.5 5.1 8 1.6Z' }),
    h('path', { key: 'b', d: 'M12.6 10.4c.25 1.6.65 2 2.1 2.2-1.45.2-1.85.6-2.1 2.2-.25-1.6-.65-2-2.1-2.2 1.45-.2 1.85-.6 2.1-2.2Z', opacity: '.7' }),
  ])
}
export function IconCopy({ size = 13 }) {
  return svg(size, [
    h('rect', { key: 'a', x: '5.4', y: '5.4', width: '8.2', height: '8.2', rx: '1.4' }),
    h('path', { key: 'b', d: 'M10.6 5.2V3.6a1.2 1.2 0 0 0-1.2-1.2H3.6a1.2 1.2 0 0 0-1.2 1.2v5.8a1.2 1.2 0 0 0 1.2 1.2h1.5' }),
  ])
}
export function IconEye({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M1.4 8S3.6 3.6 8 3.6 14.6 8 14.6 8 12.4 12.4 8 12.4 1.4 8 1.4 8Z' }),
    h('circle', { key: 'b', cx: '8', cy: '8', r: '1.9' }),
  ])
}
export function IconBlender({ size = 14 }) {
  return svg(size, [
    h('circle', { key: 'a', cx: '8', cy: '8', r: '5.6' }),
    h('circle', { key: 'b', cx: '8', cy: '8', r: '1.7' }),
    h('path', { key: 'c', d: 'M11.2 2.5 13 2l-.4 1.9' }),
  ])
}
export function IconPointer({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M3.2 2.2 12.4 7 8 8.4 6.6 12.8 3.2 2.2Z' }),
  ])
}
export function IconRotate({ size = 14 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M2.4 8a5.6 5.6 0 1 1 1.7 4' }),
    h('path', { key: 'b', d: 'M2.2 13.4V9.9h3.5' }),
  ])
}
export function IconImage({ size = 14 }) {
  return svg(size, [
    h('rect', { key: 'a', x: '1.8', y: '2.8', width: '12.4', height: '10.4', rx: '1.6' }),
    h('circle', { key: 'b', cx: '5.6', cy: '6.2', r: '1.1' }),
    h('path', { key: 'c', d: 'm2.2 12 3.5-3.2 2.5 2.2 2.4-2.4 3.2 3.2' }),
  ])
}
export function IconExternal({ size = 13 }) {
  return svg(size, [
    h('path', { key: 'a', d: 'M6.4 3.4H3.6a1.2 1.2 0 0 0-1.2 1.2v7.8a1.2 1.2 0 0 0 1.2 1.2h7.8a1.2 1.2 0 0 0 1.2-1.2v-2.8' }),
    h('path', { key: 'b', d: 'M9.4 2.4h4.2v4.2M13.4 2.6 7 9' }),
  ])
}
