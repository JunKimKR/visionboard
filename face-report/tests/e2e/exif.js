// 테스트 전용: JPEG 바이트의 SOI 바로 뒤에 EXIF 방향(0x0112) 하나만 든 APP1을 넣는다.
export function withExifOrientation(jpegBytes, orientation) {
  if (jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) throw new Error("not a JPEG");
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // "MM", 42, IFD0 at offset 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, (orientation >> 8) & 0xff, orientation & 0xff, 0x00, 0x00, // Orientation, SHORT, 1
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ];
  const exif = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
  const length = 2 + exif.length + tiff.length;
  const app1 = [0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...exif, ...tiff];
  const out = new Uint8Array(jpegBytes.length + app1.length);
  out.set(jpegBytes.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(jpegBytes.subarray(2), 2 + app1.length);
  return out;
}
