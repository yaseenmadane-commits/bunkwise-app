interface ApiReq {
  method?: string;
}

interface ApiRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiRes;
  json: (body: unknown) => void;
}

export default function handler(_req: ApiReq, res: ApiRes) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true });
}
