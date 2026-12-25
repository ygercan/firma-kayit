import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface Props {
  value: string;
  label?: string;
  onCopied?: (msg: string) => void;
  className?: string;
}

export const CopyButton: React.FC<Props> = ({
  value,
  label = "Değer",
  onCopied,
  className = "",
}) => {
  const [copied, setCopied] = useState(false);

  if (!value || !value.trim()) return null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.(`${label} kopyalandı.`);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`${label} kopyala`}
      className={`copy-btn ${copied ? "copied" : ""} ${className}`}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};
