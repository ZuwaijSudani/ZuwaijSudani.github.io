const CDN = 'https://www.gstatic.com/firebasejs/10.14.1';

const shrink = async (file) => {
  const img = await createImageBitmap(file);
  let side = 1200;
  let quality = 0.8;
  for (;;) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', quality);
    if (data.length < 600000 || side < 300) return data;
    side = Math.round(side * 0.8);
    quality = Math.max(0.5, quality - 0.1);
  }
};

export async function uploadMedia(app, file, owner, uid) {
  if (file.type.startsWith('image/')) return { image: await shrink(file) };
  if (!file.type.startsWith('video/')) throw new Error('اختر صورة أو فيديو');
  if (file.size >= 25 * 1024 * 1024) throw new Error('حجم الفيديو يجب أن يكون أقل من 25 ميغابايت');
  const s = await import(`${CDN}/firebase-storage.js`);
  const ref = s.ref(s.getStorage(app), `chat_media/support/${owner}/${uid}/${Date.now()}`);
  await s.uploadBytes(ref, file, { contentType: file.type });
  return { video: await s.getDownloadURL(ref) };
}
