import { ImageResponse } from "next/og";
import { APP_ICON_DATA_URI } from "@/lib/app-icon";

// 512px so the same image serves the browser tab (scaled down) and the
// manifest's home-screen icon (see manifest.ts).
export const size = {
  width: 512,
  height: 512,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <img src={APP_ICON_DATA_URI} width={size.width} height={size.height} alt="" />,
    { ...size },
  );
}
