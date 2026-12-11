import type { Uid } from '@corpus-relica/sdk-protocol';
interface TestTokenClaims {
  userId?: string;
  sub?: string;
  defaultCollectionId?: Uid;
  visibleCollections?: Uid[];
  environmentId?: string;
}

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function createTestJwtToken(claims: TestTokenClaims = {}): string {
  const payload = {
    userId: claims.userId,
    sub: claims.sub,
    defaultCollectionId: claims.defaultCollectionId ?? '100',
    visibleCollections: claims.visibleCollections ?? [claims.defaultCollectionId ?? '100'],
    environmentId: claims.environmentId,
  };

  return createJwtTokenFromPayload(payload);
}

export function createJwtTokenFromPayload(payload: Record<string, unknown>): string {
  const header = { alg: 'none', typ: 'JWT' };
  return `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}.signature`;
}
