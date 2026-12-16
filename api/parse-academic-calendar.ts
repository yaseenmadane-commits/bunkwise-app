import {
  mapScannerError,
  parseAcademicCalendarImage,
} from '../server/scannerService';

interface ApiReq {
  method?: string;
  body?: unknown;
}

interface ApiRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiRes;
  json: (body: unknown) => void;
}

export default async function handler(req: ApiReq, res: ApiRes) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    let payload = req.body;
    if (typeof payload === 'string') {
      payload = JSON.parse(payload);
    }
    const result = await parseAcademicCalendarImage((payload || {}) as {
      imageBase64?: string;
      mimeType?: string;
      hint?: string;
    });
    res.status(200).json(result);
  } catch (err: unknown) {
    const mapped = mapScannerError(
      err,
      'Failed to analyze academic calendar photo.'
    );
    res.status(mapped.status).json({ error: mapped.error });
  }
}
