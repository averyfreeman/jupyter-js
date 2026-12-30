import * as echarts from 'echarts';
import type { FrozenSnapshot } from '../types/export';

export interface ChartCaptureHandle {
  getActiveTimelineIndex: () => number;
  getChartDataUrls: (backgroundColor: string) => string[];
  toggleTimelinePlay: () => void;
  captureTimelineFrames: (backgroundColor: string) => Promise<string[][]>;
}

export function composeSvgStrings(
  svgs: string[],
  backgroundColor: string,
  cellWidth = 640,
  cellHeight = 420,
  gap = 20,
): string {
  const padding = 20;
  if (svgs.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${cellWidth}" height="${cellHeight}"></svg>`;
  }

  const totalWidth =
    padding * 2 + svgs.length * cellWidth + Math.max(0, svgs.length - 1) * gap;
  const totalHeight = padding * 2 + cellHeight;

  const innerGroups = svgs
    .map((svg, idx) => {
      const stripped = svg
        .replace(/^<\?xml[^>]*>\s*/i, '')
        .replace(/<svg[^>]*>/i, '')
        .replace(/<\/svg>\s*$/i, '');
      const x = padding + idx * (cellWidth + gap);
      return `  <g transform="translate(${x}, ${padding})">${stripped}</g>`;
    })
    .join('\n');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">`,
    `  <rect width="100%" height="100%" fill="${backgroundColor}" />`,
    innerGroups,
    '</svg>',
  ].join('\n');
}

export function renderSnapshotToSvg(
  snapshot: FrozenSnapshot,
  cellWidth = 640,
  cellHeight = 420,
): string {
  for (const [name, geoJson] of Object.entries(snapshot.maps)) {
    echarts.registerMap(
      name,
      geoJson as Parameters<typeof echarts.registerMap>[1],
    );
  }

  const svgs = snapshot.charts.map((opt) => {
    const chart = echarts.init(null, undefined, {
      renderer: 'svg',
      ssr: true,
      width: cellWidth,
      height: cellHeight,
    });
    try {
      chart.setOption({
        animation: false,
        ...opt,
      } as echarts.EChartsOption);
      return chart.renderToSVGString();
    } finally {
      chart.dispose();
    }
  });

  return composeSvgStrings(svgs, snapshot.backgroundColor, cellWidth, cellHeight);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode chart image for export.'));
    img.src = src;
  });
}

export async function renderSnapshotToRasterBlob(
  dataUrls: string[],
  backgroundColor: string,
  format: 'png' | 'webp',
): Promise<Blob> {
  if (dataUrls.length === 0) {
    throw new Error('No rendered chart canvas available to export.');
  }

  const images = await Promise.all(dataUrls.map(loadImage));
  const padding = 24;
  const gap = 24;
  const totalWidth =
    padding * 2 +
    images.reduce((sum, img) => sum + img.width, 0) +
    Math.max(0, images.length - 1) * gap;
  const maxHeight = Math.max(...images.map((img) => img.height));
  const totalHeight = padding * 2 + maxHeight;

  const canvas = document.createElement('canvas');
  canvas.width = totalWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  let offsetX = padding;
  for (const img of images) {
    ctx.drawImage(img, offsetX, padding);
    offsetX += img.width + gap;
  }

  const mimeType = format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${format.toUpperCase()} blob.`));
      },
      mimeType,
      format === 'webp' ? 0.92 : undefined,
    );
  });
}

export async function renderFramesToWebmBlob(
  frames: string[][],
  backgroundColor: string,
  frameDelayMs = 800,
): Promise<Blob> {
  if (frames.length === 0 || frames[0]?.length === 0) {
    throw new Error('No timeline frames available to record.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder API is not supported in this browser.');
  }

  const decodedFrames = await Promise.all(
    frames.map((frameUrls) => Promise.all(frameUrls.map(loadImage))),
  );

  const firstFrame = decodedFrames[0]!;
  const padding = 20;
  const gap = 20;
  const totalWidth =
    padding * 2 +
    firstFrame.reduce((sum, img) => sum + img.width, 0) +
    Math.max(0, firstFrame.length - 1) * gap;
  const maxHeight = Math.max(...firstFrame.map((img) => img.height));
  const totalHeight = padding * 2 + maxHeight;

  const canvas = document.createElement('canvas');
  canvas.width = totalWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: preferredMime }));
    recorder.onerror = () => reject(new Error('WebM recording failed.'));
  });

  const drawFrame = (imgs: HTMLImageElement[]) => {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, totalWidth, totalHeight);
    let offsetX = padding;
    for (const img of imgs) {
      ctx.drawImage(img, offsetX, padding);
      offsetX += img.width + gap;
    }
  };

  recorder.start();
  const clampedDelay = Math.max(150, Math.min(3000, frameDelayMs));
  for (const imgs of decodedFrames) {
    drawFrame(imgs);
    await new Promise((r) => setTimeout(r, clampedDelay));
  }
  recorder.stop();
  return stopped;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
