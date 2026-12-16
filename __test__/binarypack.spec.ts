import "./setup";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { util } from "../lib/util";
import { BinaryPack } from "../lib/dataconnection/BufferedConnection/BinaryPack";
import { pack as stockPack, unpack } from "peerjs-js-binarypack";
import { TextDecoder, TextEncoder } from "util";

class FakePeerConnection {
	createDataChannel(label: string, init: RTCDataChannelInit) {
		return { label, id: init.id ?? 0, readyState: "connecting" };
	}

	createOffer() {
		return new Promise(() => {});
	}

	close() {}
}

const fakeProvider = () =>
	({
		options: { config: {} },
		socket: { send() {} },
		emitError() {},
		_removeConnection() {},
	}) as any;

/** Sends a value from one BinaryPack connection to another, as the data channel would carry it. */
const sendOverDataChannel = (value: unknown) => {
	const sender = new BinaryPack("remote", fakeProvider(), {}) as any;
	const receiver = new BinaryPack("remote", fakeProvider(), {}) as any;
	const sent: ArrayBuffer[] = [];
	sender._bufferedSend = (message: ArrayBuffer) => sent.push(message);
	const received: unknown[] = [];
	receiver.on("data", (data: unknown) => received.push(data));

	sender._send(value, false, false);
	for (const message of sent) {
		receiver._handleDataMessage({ data: new Uint8Array(message) }, false);
	}
	return received;
};

const justBelowPowersOfTwo = [
	3.9999999999999996, 7.999999999999999, 15.999999999999998,
	-3.9999999999999996,
];
const otherDoubles = [
	0.1,
	-2.5,
	1 / 3,
	1.9999999999999998,
	123456.789,
	-1234567890123.5,
	1.5 * 2 ** -1000,
];

describe("BinaryPack doubles", () => {
	beforeEach(() => {
		// jsdom has no TextEncoder, and BinaryPack encodes strings with it.
		Object.assign(globalThis, { TextEncoder, TextDecoder });
		(globalThis as any).RTCPeerConnection = FakePeerConnection;
	});

	it.each([...justBelowPowersOfTwo, ...otherDoubles])(
		"util.pack sends %d unchanged",
		(value) => {
			expect(util.unpack(util.pack(value) as ArrayBuffer)).toBe(value);
		},
	);

	it.each(justBelowPowersOfTwo)(
		"a BinaryPack connection sends %d unchanged",
		(value) => {
			expect(sendOverDataChannel(value)).toEqual([value]);
		},
	);

	it("sends NaN as the stock encoder did, never as Infinity", () => {
		const stockNaN = unpack(stockPack(NaN) as ArrayBuffer);

		expect(Number.isFinite(stockNaN)).toBe(true);
		expect(util.unpack(util.pack(NaN) as ArrayBuffer)).toBe(stockNaN);
		expect(sendOverDataChannel(NaN)).toEqual([stockNaN]);
	});

	it("sends doubles inside objects and arrays unchanged", () => {
		const stats = {
			3: {
				performance: 4 / 7,
				runningPerformanceTotals: [0, 1 / 3, 3.9999999999999996],
			},
		};

		expect(sendOverDataChannel(stats)).toEqual([stats]);
	});
});
