import sanitizeHtml from 'sanitize-html'

// WangEditor 会输出带行内样式的 HTML；这里按白名单清洗，既保留排版又移除脚本和危险属性。
const allowedStyles = {
  '*': {
    color: [/^#[\da-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i],
    'background-color': [/^#[\da-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i, /^transparent$/i],
    'font-size': [/^\d{1,3}(px|pt|em|rem|%)$/i],
    'font-family': [/^[\w\s,'"-]+$/],
    'font-weight': [/^(normal|bold|[1-9]00)$/i],
    'font-style': [/^(normal|italic)$/i],
    'text-align': [/^(left|center|right|justify)$/i],
    'text-decoration': [/^(none|underline|line-through)$/i],
    'line-height': [/^\d{1,2}(\.\d{1,2})?(px|em|rem|%)?$/i],
    'letter-spacing': [/^-?\d{1,2}(\.\d{1,2})?(px|em|rem)?$/i],
    'text-indent': [/^\d{1,2}(em|rem|px|%)$/i],
    'margin-left': [/^\d{1,2}(em|rem|px|%)$/i],
    'vertical-align': [/^(baseline|sub|super|top|middle|bottom)$/i],
    'white-space': [/^(normal|pre|pre-wrap|nowrap)$/i]
  }
}

export const sanitizeNoteHtml = (value) => {
  if (value === undefined || value === null) return value
  return sanitizeHtml(String(value), {
    allowedTags: [
      'p', 'div', 'span', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'sub', 'sup',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
      'a', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'
    ],
    allowedAttributes: {
      '*': ['style', 'title'],
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan']
    },
    allowedStyles,
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' })
    }
  })
}
