/**
 * Casinos ask for a studio connection; the studio owner approves or rejects. Approval creates an operator
 * key. Nothing is connected until the owner approves.
 */
import crypto from 'node:crypto';
import { readData, writeData } from './dataFile.ts';
import { createOperator } from './providerOperators.ts';

export interface PartnerRequest {
  id: string;
  casinoName: string;
  websiteUrl: string;
  apiBaseUrl: string;
  contact: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  operatorId: string | null;
}

const FILE = 'partner-requests.json';
const MAX_STORED = 500;
let cache: PartnerRequest[] | null = null;
const all = () => (cache ??= readData<PartnerRequest[]>(FILE, []));
const save = () => writeData(FILE, all());

function httpsUrl(raw: unknown, label: string): string {
  try {
    const url = new URL(String(raw ?? '').trim());
    if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 200) {
      return url.href.replace(/\/+$/, '');
    }
  } catch {
    // reported below
  }
  throw new Error(`${label} must be a full https:// address`);
}

function text(raw: unknown, label: string, max: number, required = true): string {
  const value = String(raw ?? '').trim();
  if ((required && !value) || value.length > max) throw new Error(`${label} is required (up to ${max} characters)`);
  return value;
}

export function submitPartnerRequest(body: Record<string, unknown>): PartnerRequest {
  const request: PartnerRequest = {
    id: `req_${crypto.randomBytes(8).toString('hex')}`,
    casinoName: text(body.casinoName, 'Casino name', 64),
    websiteUrl: httpsUrl(body.websiteUrl, 'Website'),
    apiBaseUrl: httpsUrl(body.apiBaseUrl, 'API address'),
    contact: text(body.contact, 'Contact', 120),
    message: text(body.message, 'Message', 500, false),
    status: 'pending',
    createdAt: new Date().toISOString(),
    operatorId: null,
  };
  const list = all();
  if (list.some((r) => r.status === 'pending' && r.websiteUrl === request.websiteUrl)) {
    throw new Error('A request for this website is already waiting for review');
  }
  if (list.length >= MAX_STORED) {
    const oldestDone = list.findIndex((r) => r.status !== 'pending');
    if (oldestDone < 0) throw new Error('Too many requests are waiting. Please try again later.');
    list.splice(oldestDone, 1);
  }
  list.push(request);
  save();
  return request;
}

export function listPartnerRequests(): PartnerRequest[] {
  return [...all()].reverse();
}

export function decidePartnerRequest(id: string, approve: boolean) {
  const request = all().find((r) => r.id === id);
  if (!request || request.status !== 'pending') throw new Error('Request not found or already decided');
  let credentials: { apiKey: string; apiSecret: string } | null = null;
  if (approve) {
    const created = createOperator({
      name: request.casinoName,
      callbackBaseUrl: request.apiBaseUrl,
      allowedOrigins: [new URL(request.websiteUrl).origin],
    });
    request.operatorId = created.operator.operatorId;
    credentials = { apiKey: created.operator.apiKey, apiSecret: created.apiSecretOnce };
  }
  request.status = approve ? 'approved' : 'rejected';
  save();
  return { request, credentials };
}

export function _resetPartnerRequestsForTests() {
  cache = null;
}
