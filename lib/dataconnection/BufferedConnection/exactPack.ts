import { type Packable, Packer } from "peerjs-js-binarypack";

const DOUBLE_TAG = 0xcb;
const float64 = new DataView(new ArrayBuffer(8));

// peerjs-js-binarypack 2.1.0 works out a double's exponent with Math.log, which
// rounds up for some values just below a power of two, so 3.9999999999999996
// arrives as 4.000003814697265. This writes the double's own IEEE 754 bytes in
// the same layout, which unpack reads back unchanged.
//
// unpack reads NaN's own bytes as Infinity, so NaN goes as the zero bytes the
// stock encoder sent for it, which arrive as about 1e-308.
function packExactDouble(this: Packer, num: number) {
	float64.setFloat64(0, Number.isNaN(num) ? 0 : num);
	this.pack_uint8(DOUBLE_TAG);
	this.pack_uint32(float64.getUint32(0));
	this.pack_uint32(float64.getUint32(4));
}

/** BinaryPack's pack, except that a double crosses unchanged. */
export function pack(
	data: Packable,
): ArrayBuffer | Promise<ArrayBuffer | SharedArrayBuffer> {
	const packer = new Packer();
	packer.pack_double = packExactDouble;
	const res = packer.pack(data);
	if (res instanceof Promise) {
		return res.then(() => packer.getBuffer() as ArrayBuffer);
	}
	return packer.getBuffer() as ArrayBuffer;
}
