// Nhận diện link trong văn bản thường: http://, https://, www.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi
const TRAILING_PUNCT = /[.,;:!?'"…]+$/

function count(text, ch) {
  return text.split(ch).length - 1
}

// Bỏ dấu câu dính cuối link: "xem https://a.com/x." → link là https://a.com/x
// Giữ ")" nếu link có "(" tương ứng, vd https://vi.wikipedia.org/wiki/A_(B)
function trimUrl(url) {
  let out = url
  for (;;) {
    const before = out
    out = out.replace(TRAILING_PUNCT, '')
    if (out.endsWith(')') && count(out, ')') > count(out, '(')) out = out.slice(0, -1)
    if (out.endsWith(']') && count(out, ']') > count(out, '[')) out = out.slice(0, -1)
    if (out === before) return out
  }
}

/** Tách văn bản thành các đoạn { type: 'text' | 'link', value, href } */
export function splitLinks(text) {
  const parts = []
  let last = 0
  for (const m of (text || '').matchAll(URL_RE)) {
    const url = trimUrl(m[0])
    if (!url) continue
    if (m.index > last) parts.push({ type: 'text', value: text.slice(last, m.index) })
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
    parts.push({ type: 'link', value: url, href })
    last = m.index + url.length
  }
  if (last < (text || '').length) parts.push({ type: 'text', value: text.slice(last) })
  return parts
}

/**
 * Hiển thị văn bản với link bấm được (mở tab mới).
 * renderText(đoạn, key): tuỳ chọn, để xử lý tiếp phần chữ thường (vd tô @mention).
 */
export function LinkifiedText({ text, renderText }) {
  return splitLinks(text).map((part, i) =>
    part.type === 'link' ? (
      <a
        key={i}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-link"
      >
        {part.value}
      </a>
    ) : renderText ? (
      renderText(part.value, i)
    ) : (
      part.value
    ),
  )
}
