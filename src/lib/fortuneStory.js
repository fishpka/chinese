export async function makeStory(topic, [term, poem, reading, tip], date) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  const font = '400 54px "Noto Sans SC", sans-serif';
  await document.fonts?.load(font, topic + term + poem + reading + tip + '今日運勢生活建議成語籤詩');
  ctx.fillStyle = '#8a332a';
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = '#fff6e5';
  ctx.fillRect(42, 42, 996, 1836);
  ctx.strokeStyle = '#ba8651';
  ctx.lineWidth = 3;
  ctx.strokeRect(72, 72, 936, 1776);
  ctx.textAlign = 'center';
  function line(text, y, size, color = '#832d27') {
    ctx.fillStyle = color;
    ctx.font = font.replace('54px', size + 'px');
    ctx.fillText(text, 540, y);
  }
  line('語 境   /   成 語 籤 詩', 255, 38);
  line(date + '    ·    ' + topic, 349, 36);
  line(term, 596, 158);
  poem.split('，').forEach((verse, i) => line([...verse].join('  '), 755 + i * 95, 60, '#40352d'));
  for (const [label, text, y] of [['今日運勢', reading, 1010], ['生活建議', tip, 1325]]) {
    line(label, y, 41);
    const chars = [...text];
    let row = 0;
    while (chars.length) {
      const count = Math.min(17, chars.length);
      const part = chars.splice(0, count);
      if (chars.length && '，。！？'.includes(chars[0])) part.push(chars.shift());
      line(part.join(''), y + 88 + row++ * 68, 45, '#40352d');
    }
  }
  line('✦', 1690, 46);
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(new File([blob], term + '.png', { type: 'image/png' }));
    else reject(new Error('Image unavailable'));
  }, 'image/png'));
}
