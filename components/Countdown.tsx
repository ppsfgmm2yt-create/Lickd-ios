import React, { useState, useEffect } from 'react';
import { Text } from 'react-native';

function format(iso: string): string {
  const end = new Date(iso).getTime();
  const now = Date.now();
  if (now >= end) return 'Closed';
  const ms = end - now;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return h.toString().padStart(2, '0') + ':' + m.toString().padStart(2, '0') + ':' + s.toString().padStart(2, '0');
}

interface Props {
  iso: string;
  style?: object;
}

export const Countdown = React.memo(function Countdown({ iso, style }: Props) {
  const [text, setText] = useState(() => format(iso));
  useEffect(() => {
    const t = () => setText(format(iso));
    t();
    const id = setInterval(t, 1000);
    return () => clearInterval(id);
  }, [iso]);
  return <Text style={[{ fontVariant: ['tabular-nums'] }, style]}>{text}</Text>;
});
