import { readOtpUri } from "../shared/setup.ts";

export async function scanQr(file: File) {
	if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) throw new Error("invalid_image");
	const [{ default: decode }, bitmap] = await Promise.all([
		import("jsqr"),
		createImageBitmap(file).catch(() => {
			throw new Error("invalid_image");
		})
	]);

	try {
		const canvas = document.createElement("canvas");
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) throw new Error("invalid_image");

		for (const maxSide of [1600, 3200]) {
			const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
			canvas.width = Math.max(1, Math.round(bitmap.width * scale));
			canvas.height = Math.max(1, Math.round(bitmap.height * scale));
			context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
			const result = decode(pixels.data, pixels.width, pixels.height);
			if (result) return readOtpUri(result.data);
			if (scale === 1) break;
		}
	} finally {
		bitmap.close();
	}
	throw new Error("invalid_qr");
}
