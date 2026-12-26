import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { request, type Resolver } from '@ceoka/geo-crawler';

// The certificate is created for each run, so no private key is part of the repository.
const available = spawnSync('openssl', ['version']).status === 0 && typeof tls.setDefaultCACertificates === 'function';

describe.skipIf(!available)('HTTPS', () => {
  let server: https.Server;
  let port: number;
  let certificate: string;
  const directory = mkdtempSync(join(tmpdir(), 'ceoka-tls-'));
  const resolver: Resolver = async () => [{ address: '127.0.0.1', family: 4 }];
  const options = { timeoutMs: 3_000, maxBytes: 1_000, policy: { allowPrivateNetwork: true, resolver } };

  beforeAll(async () => {
    const [key, cert] = [join(directory, 'key.pem'), join(directory, 'cert.pem')];
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=secure.example', '-addext', 'subjectAltName=DNS:secure.example', '-keyout', key, '-out', cert], { stdio: 'ignore' });
    certificate = readFileSync(cert, 'utf8');
    server = https.createServer({ key: readFileSync(key), cert: certificate }, (req, res) => {
      res.end(`${(req.socket as tls.TLSSocket).servername as string} ${req.headers.host}`);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true });
  });

  it('refuses certificates that are not trusted', async () => {
    await expect(request(`https://secure.example:${port}/`, options)).rejects.toMatchObject({ code: 'TLS_ERROR' });
  });

  it('verifies the host name although it connects to a pinned address', async () => {
    const original = tls.getCACertificates('default');
    tls.setDefaultCACertificates([...original, certificate]);
    try {
      const response = await request(`https://secure.example:${port}/`, options);
      expect(Buffer.from(response.body).toString()).toBe(`secure.example secure.example:${port}`);
      await expect(request(`https://other.example:${port}/`, options)).rejects.toMatchObject({ code: 'TLS_ERROR' });
    } finally {
      tls.setDefaultCACertificates(original);
    }
  });
});
