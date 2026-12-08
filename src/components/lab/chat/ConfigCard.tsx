"use client";

import { useState } from "react";
import { Check, ChevronRight, Copy, Download, FileCode2, Server } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { preferredConfigurations } from "@/lib/lab/requirements";
import { configPackage, configurationText, downloadText } from "@/lib/workspace/files";
import { countConfigLines, highlightIos } from "@/lib/workspace/highlight";
import { toast } from "@/lib/workspace/toast";
import { useLab } from "../lab-context";

type LabConfiguration = ReturnType<typeof preferredConfigurations>[number];

/**
 * The run's deliverable, in the transcript: one collapsible row per device with
 * its line count, copy and download, and the configuration itself coloured so
 * interfaces and addresses stand out the way they do in IOS.
 */
export function ConfigCard({ configurations }: { configurations: LabConfiguration[] }) {
  const { lab } = useLab();
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState<string[]>(
    configurations.length > 0 ? [configurations[0].device] : [],
  );

  if (!lab || configurations.length === 0) return null;

  const copy = async (device: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(device);
      toast(en.workspace.chat.configs.copied.replace("{device}", device));
      window.setTimeout(() => setCopied((current) => (current === device ? null : current)), 1_600);
    } catch {
      toast(en.workspace.chat.configs.copyFailed, "error");
    }
  };

  const setOpenFor = (device: string, next: boolean) =>
    setOpen((current) =>
      next
        ? current.includes(device)
          ? current
          : [...current, device]
        : current.filter((item) => item !== device),
    );

  return (
    <details className="ws-cfgs" open>
      <summary>
        <FileCode2 size={14} className="ws-cfgs-icon" />
        <span className="ws-cfgs-title">{en.workspace.chat.configs.title}</span>
        <span className="ws-cfgs-meta">
          {en.workspace.chat.configs.devices.replace("{count}", String(configurations.length))}
        </span>
        <span className="ws-spacer" />
        <button
          type="button"
          className="ws-cfgs-all"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            downloadText(
              `${lab.id}-configurations.txt`,
              configPackage(lab),
              "text/plain;charset=utf-8",
            );
            toast(en.workspace.chat.configs.downloaded);
          }}
        >
          <Download size={12} />
          {en.workspace.chat.configs.downloadAll}
        </button>
      </summary>

      <div className="ws-cfg-list">
        {configurations.map((configuration) => {
          const text = configurationText(configuration);
          const expanded = open.includes(configuration.device);
          return (
            <details
              className="ws-cfg"
              key={configuration.device}
              open={expanded}
              onToggle={(event) => {
                const next = event.currentTarget.open;
                if (next !== expanded) setOpenFor(configuration.device, next);
              }}
            >
              <summary>
                <ChevronRight size={13} className="ws-cfg-chevron" />
                <Server size={13} className="ws-cfg-chip" />
                <span className="ws-cfg-device">{configuration.device}</span>
                <span className="ws-spacer" />
                <span className="ws-cfg-lines">
                  {en.workspace.chat.configs.lines.replace(
                    "{count}",
                    String(countConfigLines(text)),
                  )}
                </span>
                <button
                  type="button"
                  className="ws-cfg-action"
                  aria-label={`${en.workspace.chat.configs.copy} ${configuration.device}`}
                  title={`${en.workspace.chat.configs.copy} ${configuration.device}`}
                  onClick={(event) => {
                    event.preventDefault();
                    void copy(configuration.device, text);
                  }}
                >
                  {copied === configuration.device ? <Check size={13} /> : <Copy size={13} />}
                </button>
                <button
                  type="button"
                  className="ws-cfg-action"
                  aria-label={`${en.workspace.chat.configs.download} ${configuration.device}`}
                  title={`${en.workspace.chat.configs.download} ${configuration.device}`}
                  onClick={(event) => {
                    event.preventDefault();
                    downloadText(
                      `${configuration.device}.cfg`,
                      `${text}\n`,
                      "text/plain;charset=utf-8",
                    );
                  }}
                >
                  <Download size={13} />
                </button>
              </summary>
              <pre className="ws-cfg-code">
                {highlightIos(text).map((tokens, index) => (
                  <span className="ws-code-line" key={index}>
                    {tokens.map((token, tokenIndex) => (
                      <span className={`ws-token ws-token-${token.kind}`} key={tokenIndex}>
                        {token.text}
                      </span>
                    ))}
                    {"\n"}
                  </span>
                ))}
              </pre>
            </details>
          );
        })}
      </div>
    </details>
  );
}
