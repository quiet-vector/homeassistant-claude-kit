export const RETRY_DELAY = 3000;
export const MAX_RETRIES = 10;

/** Try to play video; if blocked by autoplay policy, mute and retry */
export function safePlay(video: HTMLVideoElement) {
  video.play().catch(() => {
    if (!video.muted) {
      video.muted = true;
      video.play().catch(() => {});
    }
  });
}
