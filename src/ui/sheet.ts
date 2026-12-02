/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 createSheet()、Sheet 类型
 * [POS]: ui 的说明层。「这页不回答」和「模型」共用这一张卡片，点空白处关掉
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface Sheet {
  open(title: string, lines: string[]): void;
  close(): void;
}

const $ = (id: string) => document.getElementById(id)!;

const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export function createSheet(): Sheet {
  const root = $('sheet');
  const close = () => { root.hidden = true; };
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  $('sheet-close').addEventListener('click', close);
  return {
    open(title, lines) {
      $('sheet-title').textContent = title;
      $('sheet-body').innerHTML = lines.map((line) => `<p>${escape(line)}</p>`).join('');
      root.hidden = false;
    },
    close,
  };
}
