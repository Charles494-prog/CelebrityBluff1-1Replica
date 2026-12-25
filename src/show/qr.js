import qrcode from 'qrcode-generator';

const EDGE = 4;

export function drawCode(canvas, text) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  const size = 12;
  canvas.width = (count + EDGE * 2) * size;
  canvas.height = canvas.width;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#000';
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (code.isDark(row, column)) pen.fillRect((column + EDGE) * size, (row + EDGE) * size, size, size);
    }
  }
}
