export interface CameraPose {
  scale: number;
  panX: number;
  panY: number;
  rotateX: number;
  rotateY: number;
  bgShift: number;
}

export interface TouchPose {
  x: number;
  y: number;
  opacity: number;
  pressed: boolean;
  ripple: number; // 0 = off, 0..1 = expanding ring progress
}

export interface VideoStageAPI {
  setCamera: (pose: CameraPose) => void;
  setTouch: (pose: TouchPose) => void;
  getTargetCenter: (selector: string) => { x: number; y: number } | null;
  setChatTransitionFade: (opacity: number) => void;
}

declare global {
  interface Window {
    __videoStage?: VideoStageAPI;
  }
}

export function initVideoStage(phoneViewport: HTMLElement): VideoStageAPI {
  document.body.classList.add('is-video-stage', 'is-record-mode');

  const app = document.getElementById('app');
  if (!app) {
    throw new Error('Missing #app root');
  }

  // Create studio stage wrappers around .phone-viewport
  const stage = document.createElement('div');
  stage.className = 'video-stage';

  const bgLayer = document.createElement('div');
  bgLayer.className = 'video-stage-bg';

  const rig = document.createElement('div');
  rig.className = 'video-camera-rig';

  const hardware = document.createElement('div');
  hardware.className = 'iphone-hardware';
  hardware.innerHTML = `
    <span class="hw-btn hw-action" aria-hidden="true"></span>
    <span class="hw-btn hw-vol-up" aria-hidden="true"></span>
    <span class="hw-btn hw-vol-down" aria-hidden="true"></span>
    <span class="hw-btn hw-power" aria-hidden="true"></span>
  `;

  const screenSlot = document.createElement('div');
  screenSlot.className = 'iphone-screen-slot';

  // Touch indicator mounted directly inside phone-viewport so it tracks 3D tilt & zoom pixel-perfectly
  const touchEl = document.createElement('div');
  touchEl.className = 'touch-cursor';
  touchEl.innerHTML = `
    <span class="touch-ripple"></span>
    <span class="touch-dot"></span>
  `;

  // Move phoneViewport inside hardware frame
  phoneViewport.parentElement?.removeChild(phoneViewport);
  phoneViewport.appendChild(touchEl);
  screenSlot.appendChild(phoneViewport);
  hardware.appendChild(screenSlot);
  rig.appendChild(hardware);
  stage.appendChild(bgLayer);
  stage.appendChild(rig);

  // Replace app content cleanly with the 1080x1080 stage
  app.innerHTML = '';
  app.appendChild(stage);

  const rippleEl = touchEl.querySelector('.touch-ripple') as HTMLElement;
  const dotEl = touchEl.querySelector('.touch-dot') as HTMLElement;

  const api: VideoStageAPI = {
    setCamera(pose: CameraPose) {
      const totalScale = 1.07 * pose.scale;
      const hasTilt = Math.abs(pose.rotateX) > 0.01 || Math.abs(pose.rotateY) > 0.01;
      rig.style.transform = hasTilt
        ? `perspective(1500px) translate(${pose.panX.toFixed(2)}px, ${pose.panY.toFixed(2)}px) scale(${totalScale.toFixed(4)}) rotateX(${pose.rotateX.toFixed(3)}deg) rotateY(${pose.rotateY.toFixed(3)}deg)`
        : `translate(${pose.panX.toFixed(2)}px, ${pose.panY.toFixed(2)}px) scale(${totalScale.toFixed(4)})`;

      // Subtle breathing gradient shift
      const hueOffset = (pose.bgShift * 14).toFixed(2);
      const posX = (24 + pose.bgShift * 16).toFixed(2);
      const posY = (20 + Math.sin(pose.bgShift * Math.PI) * 14).toFixed(2);
      bgLayer.style.background =
        `radial-gradient(circle at ${posX}% ${posY}%, rgba(114, 88, 245, 0.56) 0%, transparent 54%), ` +
        `radial-gradient(circle at ${(82 - pose.bgShift * 14).toFixed(2)}% ${(80 - pose.bgShift * 10).toFixed(2)}%, rgba(56, 134, 248, 0.50) 0%, transparent 58%), ` +
        `linear-gradient(145deg, #0b1026 0%, #141a3a 48%, #0c142d 100%)`;
      bgLayer.style.filter = `hue-rotate(${hueOffset}deg)`;
    },

    setTouch(pose: TouchPose) {
      touchEl.style.opacity = pose.opacity.toFixed(3);
      touchEl.style.transform = `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, 0px)`;
      dotEl.style.transform = `translate(-50%, -50%) scale(${pose.pressed ? '0.82' : '1'})`;
      dotEl.style.background = pose.pressed
        ? 'rgba(255, 255, 255, 0.36)'
        : 'rgba(255, 255, 255, 0.22)';

      if (pose.ripple > 0 && pose.ripple < 1) {
        const s = 0.85 + pose.ripple * 1.15;
        const a = Math.max(0, 1 - pose.ripple) * 0.72;
        rippleEl.style.opacity = a.toFixed(3);
        rippleEl.style.transform = `translate(-50%, -50%) scale(${s.toFixed(3)})`;
      } else {
        rippleEl.style.opacity = '0';
      }
    },

    getTargetCenter(selector: string) {
      const el = phoneViewport.querySelector<HTMLElement>(selector);
      if (!el) return null;
      // Measure in untransformed local viewport space by temporarily neutralizing rig transform?
      // Better: compute relative to phoneViewport bounding rect normalized by viewport logical 390x844
      const prevTransform = rig.style.transform;
      rig.style.transform = 'none';
      const vpRect = phoneViewport.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      rig.style.transform = prevTransform;
      if (vpRect.width === 0 || vpRect.height === 0) return null;
      const scaleX = 390 / vpRect.width;
      const scaleY = 844 / vpRect.height;
      return {
        x: (elRect.left + elRect.width / 2 - vpRect.left) * scaleX,
        y: (elRect.top + elRect.height / 2 - vpRect.top) * scaleY,
      };
    },

    setChatTransitionFade(opacity: number) {
      const chatMsgs = document.getElementById('chat-messages');
      if (chatMsgs) {
        chatMsgs.style.opacity = opacity.toFixed(3);
      }
    },
  };

  api.setCamera({ scale: 1.0, panX: 0, panY: 0, rotateX: 2.2, rotateY: -5.0, bgShift: 0 });
  api.setTouch({ x: 195, y: 680, opacity: 0, pressed: false, ripple: 0 });
  window.__videoStage = api;
  return api;
}
