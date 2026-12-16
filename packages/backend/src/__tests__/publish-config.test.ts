/**
 * What `npm publish` would send for the three packages: npmjs with public
 * access, one version for all three (and for the root package.json, which
 * is never published), the internal dependency on that version, and a tarball of the built code without tests, with the
 * repository's LICENSE and NOTICE and its own README. The repository's
 * README states the same version (scripts/bump-version.sh sets it). The
 * release steps are in docs/RELEASING.md. Needs no Portal.
 */

import { readFileSync } from 'fs';
import { join, resolve } from 'path';

const ROOT = resolve(__dirname, '../../../..');
const PACKAGES = ['protocol', 'backend', 'frontend'];

interface PackageJson {
  name: string;
  version: string;
  private?: boolean;
  files?: string[];
  scripts?: Record<string, string>;
  publishConfig?: { access?: string; registry?: string };
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

function packageJson(pkg: string): PackageJson {
  return JSON.parse(read(`packages/${pkg}/package.json`));
}

describe('the published packages', () => {
  const version = packageJson('protocol').version;

  it.each(PACKAGES)('%s publishes to npmjs with public access', (pkg) => {
    const json = packageJson(pkg);
    expect(json.name).toBe(`@corpus-relica/sdk-${pkg}`);
    expect(json.private).toBeUndefined();
    expect(json.publishConfig).toEqual({
      access: 'public',
      registry: 'https://registry.npmjs.org/',
    });
  });

  it.each(PACKAGES)('%s has the same version as the others', (pkg) => {
    expect(packageJson(pkg).version).toBe(version);
  });

  it("the root package.json, never published, carries the packages' version", () => {
    const root: PackageJson = JSON.parse(read('package.json'));
    expect(root.private).toBe(true);
    expect(root.version).toBe(version);
  });

  it.each(['backend', 'frontend'])('%s depends on the protocol of its own version', (pkg) => {
    expect(packageJson(pkg).dependencies?.['@corpus-relica/sdk-protocol']).toBe(`^${version}`);
  });

  it.each(PACKAGES)("%s publishes dist and NOTICE, built without tests or mocks", (pkg) => {
    const json = packageJson(pkg);
    expect(json.files).toEqual(['dist', 'NOTICE']);
    expect(json.scripts?.build).toBe('tsc -p tsconfig.build.json');
    const build = JSON.parse(read(`packages/${pkg}/tsconfig.build.json`));
    expect(build.exclude).toEqual(expect.arrayContaining(['src/**/__tests__/**', 'src/**/__mocks__/**']));
  });

  it.each(PACKAGES)("%s carries the repository's LICENSE and NOTICE, and a README", (pkg) => {
    expect(read(`packages/${pkg}/LICENSE`)).toBe(read('LICENSE'));
    expect(read(`packages/${pkg}/NOTICE`)).toBe(read('NOTICE'));
    expect(read(`packages/${pkg}/README.md`)).toContain(`# @corpus-relica/sdk-${pkg}`);
  });

  it("the README states the packages' version", () => {
    const stated = read('README.md').match(/\*\*Version:\*\* `([^`]+)`/);
    expect(stated?.[1]).toBe(version);
  });
});
