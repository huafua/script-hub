/**
 * README 渲染模組 (純原生 JavaScript 實現 Markdown 解析，零第三方依賴)
 */

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInline(str) {
  let s = escapeHtml(str);
  // 行內代碼 `code`
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  // 粗體 **bold**
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // 斜體 *italic*
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // 連結 [text](url)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  // 支援 Markdown 中換行標籤 <br>
  s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br>');
  return s;
}

/**
 * 簡易而健壯的原生 Markdown 轉 HTML 解析器
 */
function renderMarkdown(md) {
  if (!md) return '';

  // 1. 抽取代碼區塊，防止代碼內容被內部規則替換
  const codeBlocks = [];
  const placeholderPrefix = '___MD_CODE_BLOCK_';
  let processed = md.replace(/```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g, (match, lang, code) => {
    const placeholder = `${placeholderPrefix}${codeBlocks.length}___`;
    codeBlocks.push({ lang, code: escapeHtml(code.trimEnd()) });
    return placeholder;
  });

  const lines = processed.split(/\r?\n/);
  const output = [];
  let inList = false;
  let inTable = false;
  let tableRows = [];

  const flushList = () => {
    if (inList) {
      output.push('</ul>');
      inList = false;
    }
  };

  const flushTable = () => {
    if (inTable) {
      if (tableRows.length > 0) {
        let tableHtml = '<div class="markdown-table-wrapper"><table>';
        // 表頭
        const headerCells = tableRows[0];
        tableHtml += '<thead><tr>';
        headerCells.forEach((c) => {
          tableHtml += `<th>${formatInline(c)}</th>`;
        });
        tableHtml += '</tr></thead>';

        // 內容 (略過第 2 行的分隔線)
        tableHtml += '<tbody>';
        for (let i = 2; i < tableRows.length; i++) {
          tableHtml += '<tr>';
          tableRows[i].forEach((c) => {
            tableHtml += `<td>${formatInline(c)}</td>`;
          });
          tableHtml += '</tr>';
        }
        tableHtml += '</tbody></table></div>';
        output.push(tableHtml);
      }
      inTable = false;
      tableRows = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // 表格解析 (| ... |)
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushList();
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((s) => s.trim());
      inTable = true;
      tableRows.push(cells);
      continue;
    } else {
      flushTable();
    }

    // 代碼區塊預留位置還原
    if (trimmed.startsWith(placeholderPrefix) && trimmed.endsWith('___')) {
      flushList();
      const idx = parseInt(
        trimmed.replace(placeholderPrefix, '').replace('___', ''),
        10
      );
      const b = codeBlocks[idx];
      output.push(`<pre><code class="language-${b.lang || 'text'}">${b.code}</code></pre>`);
      continue;
    }

    // 分隔線
    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      flushList();
      output.push('<hr>');
      continue;
    }

    // 標題
    if (trimmed.startsWith('#### ')) {
      flushList();
      output.push(`<h4>${formatInline(trimmed.slice(5))}</h4>`);
      continue;
    }
    if (trimmed.startsWith('### ')) {
      flushList();
      output.push(`<h3>${formatInline(trimmed.slice(4))}</h3>`);
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushList();
      output.push(`<h2>${formatInline(trimmed.slice(3))}</h2>`);
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushList();
      output.push(`<h1>${formatInline(trimmed.slice(2))}</h1>`);
      continue;
    }

    // 引言 (Blockquote)
    if (trimmed.startsWith('> ')) {
      flushList();
      output.push(`<blockquote>${formatInline(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    // 無序清單 (- 或 *)
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      if (!inList) {
        output.push('<ul>');
        inList = true;
      }
      output.push(`<li>${formatInline(trimmed.slice(2))}</li>`);
      continue;
    } else {
      flushList();
    }

    // 空行略過
    if (!trimmed) {
      continue;
    }

    // 一般段落
    output.push(`<p>${formatInline(trimmed)}</p>`);
  }

  flushList();
  flushTable();

  return output.join('\n');
}

// --- 初始化載入 README 內容 ---
async function initReadme() {
  const container = document.getElementById('readme-content');
  if (!container) return;

  try {
    let markdownContent = '';

    // 優先嘗試 /api/readme，若伺服器尚未重啟 (HTTP 404) 則自動回退讀取 /README.md 靜態檔案
    try {
      const res = await fetch('/api/readme');
      if (res.ok) {
        const data = await res.json();
        markdownContent = data.content || '';
      }
    } catch {
      // 忽略錯誤，轉向靜態檔案回退機制
    }

    if (!markdownContent) {
      const staticRes = await fetch('/README.md');
      if (staticRes.ok) {
        markdownContent = await staticRes.text();
      } else {
        throw new Error(`無法讀取文檔 (HTTP ${staticRes.status})`);
      }
    }

    if (!markdownContent) {
      throw new Error('文檔內容為空');
    }

    container.innerHTML = renderMarkdown(markdownContent);
  } catch (err) {
    console.error('Load readme error:', err);
    container.innerHTML = `
      <div class="empty-state-box">
        <div class="empty-state-title">載入說明文件失敗</div>
        <div class="empty-state-desc">${escapeHtml(err.message)}</div>
      </div>
    `;
  }
}

// 監聽載入事件
document.addEventListener('DOMContentLoaded', initReadme);
