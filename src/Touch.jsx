import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useWebHaptics } from 'web-haptics/react';
import { X, Vibrate, Volume2, Sparkles } from 'lucide-react';
import { createFeedback, patterns, webPulse } from './anti/feedback';
import { createWebSounds } from './anti/webSounds';

const key = 'medilog-touch-v1';
const defaults = { enabled: true, sound: false, motion: true, strong: false };
export const Touch = React.createContext(() => {});
export const usePulse = () => React.useContext(Touch);

export function useTouch() {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(key)) }; }
    catch { return defaults; }
  });
  const { trigger, cancel } = useWebHaptics();
  // 한 번의 입력에 하나의 채널만 진동을 전달한다. 미지원 브라우저에서도 조작은 그대로 처리한다.
  const signal = useMemo(() => createFeedback((event, strong) => {
    if (typeof navigator.vibrate === "function") return webPulse(event, strong);
    const pattern = patterns[strong ? 'strong' : 'normal'][event];
    return trigger(pattern);
  }), [trigger]);
  const audio = useRef(null);
  useEffect(() => {
    if (!prefs.sound) return;
    const sounds = createWebSounds();
    audio.current = sounds;
    window.addEventListener('pointerdown', sounds.arm, true);
    window.addEventListener('keydown', sounds.arm, true);
    return () => {
      window.removeEventListener('pointerdown', sounds.arm, true);
      window.removeEventListener('keydown', sounds.arm, true);
      sounds.dispose();
      audio.current = null;
    };
  }, [prefs.sound]);
  const pulse = useCallback((event) => {
    signal(event, { ...prefs, play: prefs.sound ? audio.current?.play : undefined });
  }, [prefs, signal]);
  function change(name) {
    const next = { ...prefs, [name]: !prefs[name] };
    setPrefs(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* 이번 실행에만 적용 */ }
    if (!next.enabled) cancel();
    else if (name === 'enabled' || name === 'strong') signal('drop', next);
  }
  return { pulse, prefs, change };
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="ml-sheet" aria-label={title} onCancel={onClose}
    onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div>
      <div className="sheet-title"><h2>{title}</h2>
        <button aria-label="닫기" onClick={onClose}><X size={20}/></button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function TouchSettings({ prefs, change, onClose }) {
  return <Sheet title="터치 설정" onClose={onClose}>
    {[
      ['enabled', '햅틱 피드백', Vibrate],
      ...(prefs.enabled ? [['strong','강한 진동', Vibrate]] : []),
      ['sound', '조작 효과음', Volume2],
      ['motion', '입체 모션', Sparkles],
    ].map(([key, label, Icon]) => <button className="toggle-row" key={key} role="switch"
      aria-checked={prefs[key]} onClick={() => change(key)}>
      <Icon size={18}/>{label}<i/>
    </button>)}
    <p>햅틱은 지원 기기에서만 느껴집니다. 기기의 동작 줄이기 설정이 우선하며, 타이머 종료 알림은 별도로 작동합니다.</p>
  </Sheet>;
}
