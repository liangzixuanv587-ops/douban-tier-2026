import { getDemoDataset, jsonResponse } from './_lib.js';

export async function onRequestGet() {
  return jsonResponse(getDemoDataset(), 200, { 'Cache-Control': 'public, max-age=3600' });
}
