import { useCallback, useRef, useState } from 'react';

/** 乐观发送中的消息（微信式：气泡立即出现，转圈发送中；失败变红色感叹号可点重试） */
export type PendingItem = {
  key: string;
  content?: string;
  /** 用于气泡展示的图片地址（本地 uri 或已上传 url） */
  images?: string[];
  voice?: { url: string; duration: number; path?: string };
  file?: { name: string; size: number; url?: string };
  status: 'sending' | 'failed';
  error?: string;
  retry: () => void;
};

type Draft = Omit<PendingItem, 'key' | 'status' | 'retry' | 'error'>;

export function useOptimistic() {
  const [pending, setPending] = useState<PendingItem[]>([]);
  const seq = useRef(0);
  const removePending = useCallback((key: string) => {
    setPending((prev) => prev.filter((p) => p.key !== key));
  }, []);

  const sendPending = useCallback(
    (draft: Draft, task: () => Promise<void>) => {
      const key = `p${Date.now()}_${++seq.current}`;
      const run = async () => {
        setPending((prev) => prev.map((p) => (p.key === key ? { ...p, status: 'sending', error: undefined } : p)));
        try {
          await task();
          setPending((prev) => prev.filter((p) => p.key !== key));
        } catch (e: any) {
          const msg = e?.message || '发送失败';
          setPending((prev) => prev.map((p) => (p.key === key ? { ...p, status: 'failed', error: msg } : p)));
        }
      };
      setPending((prev) => [
        ...prev,
        {
          ...draft,
          key,
          status: 'sending',
          retry: () => {
            void run();
          },
        },
      ]);
      void run();
    },
    [],
  );

  return { pending, sendPending, removePending };
}
