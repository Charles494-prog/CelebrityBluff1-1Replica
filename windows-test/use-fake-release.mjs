const realFetch = globalThis.fetch;
const home = process.env.FAKE_RELEASE;
const RELEASES = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/(.+)$/;

globalThis.fetch = (address, options) => {
  const path = home && RELEASES.exec(String(address))?.[1];
  return realFetch(path ? `${home}/${path}` : address, options);
};
