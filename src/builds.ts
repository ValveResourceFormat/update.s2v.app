// What the bucket holds, written by the publish routes in the shape the manifest serves:
// - stable.json, the stable channel. Its files stay on GitHub.
// - dev.json, the published dev channel and the one it replaced.
// - dev/, the files of those two dev builds, each in a folder named by its sha256 and with the build
//   number in its name. A path is never reused, so the files are served as immutable.
// - provenance/, one {sha256}.json per published file of either channel: the array of its Sigstore
//   attestation bundles. Immutable like the dev files, and removed with a dev build's files.

export const STABLE_KEY = 'stable.json';
export const DEV_KEY = 'dev.json';

// A file is served at this path followed by its key.
export const FILES_PATH = '/v1/';
export const FILE_KEY_PATTERN =
	/^(dev\/[0-9a-f]{64}\/[\w.-]{1,128}|provenance\/[0-9a-f]{64}\.json)$/;

export const FILE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

// Files the GUI knows how to install, mapped to their runtime identifier. Artifacts must be
// uploaded with archive: false so the artifact name and digest are those of the file itself.
export const GUI_ASSETS = new Map([['Source2Viewer.exe', 'win-x64']]);

// Shipped GUIs and the website's dev page read these, so fields are only ever added, never removed
// or renamed.

export interface ManifestAsset {
	name: string;
	url: string;
	size: number;
	sha256: string;
	provenance: string;
}

export interface StableChannel {
	version: string;
	date: string | null;
	releaseNotesUrl: string;
	assets: Record<string, ManifestAsset>;
}

export interface DevChannel {
	buildNumber: number;
	commit: string;
	title: string;
	date: string;
	runUrl: string;
	assets: Record<string, ManifestAsset>;
}

export interface DevRecord {
	current: DevChannel;
	// Kept for clients still holding a manifest from before the current build was published.
	previous: DevChannel | null;
}

// Source2Viewer.exe of build 7670 is stored as Source2Viewer-7670.exe.
export function numberedFileName(name: string, buildNumber: number): string {
	const dot = name.lastIndexOf('.');

	if (dot <= 0) {
		return `${name}-${buildNumber}`;
	}

	return `${name.slice(0, dot)}-${buildNumber}${name.slice(dot)}`;
}

// Source2Viewer.exe of build 7670 is stored as dev/{sha256}/Source2Viewer-7670.exe.
export function devFileKey(
	sha256: string,
	name: string,
	buildNumber: number,
): string {
	return `dev/${sha256}/${numberedFileName(name, buildNumber)}`;
}

export function provenanceKey(sha256: string): string {
	return `provenance/${sha256}.json`;
}

export function fileUrl(env: Env, key: string): string {
	return `${env.PUBLIC_ORIGIN}${FILES_PATH}${key}`;
}

// The keys of every file stored for a dev build.
export function devBuildKeys(build: DevChannel): string[] {
	return Object.values(build.assets).flatMap((asset) => [
		devFileKey(asset.sha256, asset.name, build.buildNumber),
		provenanceKey(asset.sha256),
	]);
}

export async function readJson<T>(env: Env, key: string): Promise<T | null> {
	const object = await env.BUILDS.get(key);

	return object ? object.json<T>() : null;
}

export async function writeJson(
	env: Env,
	key: string,
	value: unknown,
): Promise<void> {
	await env.BUILDS.put(key, JSON.stringify(value), {
		httpMetadata: { contentType: 'application/json' },
	});
}
