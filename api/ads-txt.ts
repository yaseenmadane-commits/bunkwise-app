interface ApiReq {
  method?: string;
}

interface ApiRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiRes;
  send: (body: string) => void;
}

export default function handler(_req: ApiReq, res: ApiRes) {
  const raw = String(
    process.env.ADSENSE_PUBLISHER_ID ||
      process.env.VITE_ADSENSE_CLIENT_ID ||
      ''
  ).trim();

  const pubMatch = raw.match(/(?:ca-)?(pub-\d{10,24})/);
  if (!pubMatch) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.status(404).send('ads.txt not configured.');
    return;
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.status(200).send(`google.com, ${pubMatch[1]}, DIRECT, f08c47fec0942fa0\n`);
}
