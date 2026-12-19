// Sổ chi tiêu: loads the Vietnamese language data from vie.b64.txt, then starts the OCR worker.
const realFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = String((input && input.url) || input);
  if (/vie\.traineddata(\.gz)?$/.test(url)) {
    const res = await realFetch(url.replace(/vie\.traineddata(\.gz)?$/, 'vie.b64.txt'));
    if (!res.ok) return res;
    const bin = atob((await res.text()).trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, { status: 200 });
  }
  return realFetch(input, init);
};
importScripts('worker.min.js');
