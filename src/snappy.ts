// Larger than any attestation bundle.
const MAX_LENGTH = 1 << 20;

// Decompresses a raw snappy block: the decompressed length, then literal and copy elements.
export function snappyDecompress(input: Uint8Array): Uint8Array {
	let position = 0;

	function readByte(): number {
		const byte = input[position];

		if (byte === undefined) {
			throw new Error('Snappy data is truncated');
		}

		position += 1;

		return byte;
	}

	function readLittleEndian(byteCount: number): number {
		let value = 0;

		for (let i = 0; i < byteCount; i++) {
			value += readByte() * 2 ** (8 * i);
		}

		return value;
	}

	// The decompressed length is a base 128 varint, low bits first.
	let length = 0;
	let scale = 1;
	let lengthByte: number;

	do {
		// A 32 bit length takes at most 5 bytes.
		if (scale > 2 ** 28) {
			throw new Error('Snappy data is malformed');
		}

		lengthByte = readByte();
		length += (lengthByte & 0x7f) * scale;
		scale *= 128;

		if (length > MAX_LENGTH) {
			throw new Error('Snappy data is too large');
		}
	} while (lengthByte >= 0x80);

	const output = new Uint8Array(length);
	let written = 0;

	while (position < input.length) {
		const tag = readByte();
		const kind = tag & 3;

		if (kind === 0) {
			let size = (tag >> 2) + 1;

			// Sizes above 60 are stored in the 1 to 4 bytes that follow.
			if (size > 60) {
				size = readLittleEndian(size - 60) + 1;
			}

			if (position + size > input.length || written + size > length) {
				throw new Error('Snappy data is malformed');
			}

			output.set(input.subarray(position, position + size), written);
			position += size;
			written += size;

			continue;
		}

		let size: number;
		let offset: number;

		if (kind === 1) {
			size = ((tag >> 2) & 7) + 4;
			offset = (tag >> 5) * 256 + readByte();
		} else if (kind === 2) {
			size = (tag >> 2) + 1;
			offset = readLittleEndian(2);
		} else {
			size = (tag >> 2) + 1;
			offset = readLittleEndian(4);
		}

		if (offset === 0 || offset > written || written + size > length) {
			throw new Error('Snappy data is malformed');
		}

		// A copy can overlap the bytes it writes, so it repeats them one at a time.
		for (let i = 0; i < size; i++) {
			output[written] = output[written - offset] as number;
			written += 1;
		}
	}

	if (written !== length) {
		throw new Error('Snappy data is malformed');
	}

	return output;
}
