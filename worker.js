var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// node_modules/postal-mime/src/decode-strings.js
var textEncoder = new TextEncoder();
var base64Chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var base64Lookup = new Uint8Array(256);
for (let i = 0; i < base64Chars.length; i++) {
  base64Lookup[base64Chars.charCodeAt(i)] = i;
}
function decodeBase64(base64) {
  let bufferLength = Math.ceil(base64.length / 4) * 3;
  const len = base64.length;
  let p = 0;
  if (base64.length % 4 === 3) {
    bufferLength--;
  } else if (base64.length % 4 === 2) {
    bufferLength -= 2;
  } else if (base64[base64.length - 1] === "=") {
    bufferLength--;
    if (base64[base64.length - 2] === "=") {
      bufferLength--;
    }
  }
  const arrayBuffer = new ArrayBuffer(bufferLength);
  const bytes = new Uint8Array(arrayBuffer);
  for (let i = 0; i < len; i += 4) {
    let encoded1 = base64Lookup[base64.charCodeAt(i)];
    let encoded2 = base64Lookup[base64.charCodeAt(i + 1)];
    let encoded3 = base64Lookup[base64.charCodeAt(i + 2)];
    let encoded4 = base64Lookup[base64.charCodeAt(i + 3)];
    bytes[p++] = encoded1 << 2 | encoded2 >> 4;
    bytes[p++] = (encoded2 & 15) << 4 | encoded3 >> 2;
    bytes[p++] = (encoded3 & 3) << 6 | encoded4 & 63;
  }
  return arrayBuffer;
}
__name(decodeBase64, "decodeBase64");
var charsetAliases = /* @__PURE__ */ new Map([
  ["iso-8859-8-i", "iso-8859-8"],
  ["iso-8859-8-e", "iso-8859-8"]
]);
function getDecoder(charset) {
  charset = (charset || "utf8").trim().toLowerCase();
  charset = charsetAliases.get(charset) || charset;
  let decoder;
  try {
    decoder = new TextDecoder(charset);
  } catch (err) {
    decoder = new TextDecoder("windows-1252");
  }
  return decoder;
}
__name(getDecoder, "getDecoder");
async function blobToArrayBuffer(blob) {
  if ("arrayBuffer" in blob) {
    return await blob.arrayBuffer();
  }
  const fr = new FileReader();
  return new Promise((resolve, reject) => {
    fr.onload = function(e) {
      resolve(e.target.result);
    };
    fr.onerror = function(e) {
      reject(fr.error);
    };
    fr.readAsArrayBuffer(blob);
  });
}
__name(blobToArrayBuffer, "blobToArrayBuffer");
function getHex(c) {
  if (c >= 48 && c <= 57 || c >= 97 && c <= 102 || c >= 65 && c <= 70) {
    return String.fromCharCode(c);
  }
  return false;
}
__name(getHex, "getHex");
function decodeWord(charset, encoding, str) {
  let splitPos = charset.indexOf("*");
  if (splitPos >= 0) {
    charset = charset.substr(0, splitPos);
  }
  encoding = encoding.toUpperCase();
  let byteStr;
  if (encoding === "Q") {
    str = str.replace(/=\s+([0-9a-fA-F])/g, "=$1").replace(/[_\s]/g, " ");
    let buf = textEncoder.encode(str);
    let encodedBytes = [];
    for (let i = 0, len = buf.length; i < len; i++) {
      let c = buf[i];
      if (i <= len - 2 && c === 61) {
        let c1 = getHex(buf[i + 1]);
        let c2 = getHex(buf[i + 2]);
        if (c1 && c2) {
          let c3 = parseInt(c1 + c2, 16);
          encodedBytes.push(c3);
          i += 2;
          continue;
        }
      }
      encodedBytes.push(c);
    }
    byteStr = new ArrayBuffer(encodedBytes.length);
    let dataView = new DataView(byteStr);
    for (let i = 0, len = encodedBytes.length; i < len; i++) {
      dataView.setUint8(i, encodedBytes[i]);
    }
  } else if (encoding === "B") {
    byteStr = decodeBase64(str.replace(/[^a-zA-Z0-9\+\/=]+/g, ""));
  } else {
    byteStr = textEncoder.encode(str);
  }
  return getDecoder(charset).decode(byteStr);
}
__name(decodeWord, "decodeWord");
function decodeWords(str) {
  let joinString = true;
  let done = false;
  while (!done) {
    let result = (str || "").toString().replace(
      /(=\?([^?]+)\?[Bb]\?([^?]*)\?=)\s*(?==\?([^?]+)\?[Bb]\?[^?]*\?=)/g,
      (match, left, chLeft, encodedLeftStr, chRight) => {
        if (!joinString) {
          return match;
        }
        if (chLeft === chRight && encodedLeftStr.length % 4 === 0 && !/=$/.test(encodedLeftStr)) {
          return left + "__\0JOIN\0__";
        }
        return match;
      }
    ).replace(
      /(=\?([^?]+)\?[Qq]\?[^?]*\?=)\s*(?==\?([^?]+)\?[Qq]\?[^?]*\?=)/g,
      (match, left, chLeft, chRight) => {
        if (!joinString) {
          return match;
        }
        if (chLeft === chRight) {
          return left + "__\0JOIN\0__";
        }
        return match;
      }
    ).replace(/(\?=)?__\x00JOIN\x00__(=\?([^?]+)\?[QqBb]\?)?/g, "").replace(/(=\?[^?]+\?[QqBb]\?[^?]*\?=)\s+(?==\?[^?]+\?[QqBb]\?[^?]*\?=)/g, "$1").replace(
      /=\?([\w_\-*]+)\?([QqBb])\?([^?]*)\?=/g,
      (m, charset, encoding, text) => decodeWord(charset, encoding, text)
    );
    if (joinString && result.indexOf("\uFFFD") >= 0) {
      joinString = false;
    } else {
      return result;
    }
  }
}
__name(decodeWords, "decodeWords");
function decodeURIComponentWithCharset(encodedStr, charset) {
  charset = charset || "utf-8";
  let encodedBytes = [];
  for (let i = 0; i < encodedStr.length; i++) {
    let c = encodedStr.charAt(i);
    if (c === "%" && /^[a-f0-9]{2}/i.test(encodedStr.substr(i + 1, 2))) {
      let byte = encodedStr.substr(i + 1, 2);
      i += 2;
      encodedBytes.push(parseInt(byte, 16));
    } else if (c.charCodeAt(0) > 126) {
      c = textEncoder.encode(c);
      for (let j = 0; j < c.length; j++) {
        encodedBytes.push(c[j]);
      }
    } else {
      encodedBytes.push(c.charCodeAt(0));
    }
  }
  const byteStr = new ArrayBuffer(encodedBytes.length);
  const dataView = new DataView(byteStr);
  for (let i = 0, len = encodedBytes.length; i < len; i++) {
    dataView.setUint8(i, encodedBytes[i]);
  }
  return getDecoder(charset).decode(byteStr);
}
__name(decodeURIComponentWithCharset, "decodeURIComponentWithCharset");
function decodeParameterValueContinuations(header) {
  let paramKeys = /* @__PURE__ */ new Map();
  Object.keys(header.params).forEach((key) => {
    let match = key.match(/\*((\d+)\*?)?$/);
    if (!match) {
      return;
    }
    let actualKey = key.substr(0, match.index).toLowerCase();
    let nr = Number(match[2]) || 0;
    let paramVal;
    if (!paramKeys.has(actualKey)) {
      paramVal = {
        charset: false,
        values: []
      };
      paramKeys.set(actualKey, paramVal);
    } else {
      paramVal = paramKeys.get(actualKey);
    }
    let value = header.params[key];
    if (nr === 0 && match[0].charAt(match[0].length - 1) === "*" && (match = value.match(/^([^']*)'[^']*'(.*)$/))) {
      paramVal.charset = match[1] || "utf-8";
      value = match[2];
    }
    paramVal.values.push({ nr, value });
    delete header.params[key];
  });
  paramKeys.forEach((paramVal, key) => {
    header.params[key] = decodeURIComponentWithCharset(
      paramVal.values.sort((a, b) => a.nr - b.nr).map((a) => a.value).join(""),
      paramVal.charset
    );
  });
}
__name(decodeParameterValueContinuations, "decodeParameterValueContinuations");

// node_modules/postal-mime/src/pass-through-decoder.js
var PassThroughDecoder = class {
  static {
    __name(this, "PassThroughDecoder");
  }
  constructor() {
    this.chunks = [];
  }
  update(line) {
    this.chunks.push(line);
    this.chunks.push("\n");
  }
  finalize() {
    return blobToArrayBuffer(new Blob(this.chunks, { type: "application/octet-stream" }));
  }
};

// node_modules/postal-mime/src/base64-decoder.js
var Base64Decoder = class {
  static {
    __name(this, "Base64Decoder");
  }
  constructor(opts) {
    opts = opts || {};
    this.decoder = opts.decoder || new TextDecoder();
    this.maxChunkSize = 100 * 1024;
    this.chunks = [];
    this.remainder = "";
  }
  update(buffer) {
    let str = this.decoder.decode(buffer);
    str = str.replace(/[^a-zA-Z0-9+\/]+/g, "");
    this.remainder += str;
    if (this.remainder.length >= this.maxChunkSize) {
      let allowedBytes = Math.floor(this.remainder.length / 4) * 4;
      let base64Str;
      if (allowedBytes === this.remainder.length) {
        base64Str = this.remainder;
        this.remainder = "";
      } else {
        base64Str = this.remainder.substr(0, allowedBytes);
        this.remainder = this.remainder.substr(allowedBytes);
      }
      if (base64Str.length) {
        this.chunks.push(decodeBase64(base64Str));
      }
    }
  }
  finalize() {
    if (this.remainder && !/^=+$/.test(this.remainder)) {
      this.chunks.push(decodeBase64(this.remainder));
    }
    return blobToArrayBuffer(new Blob(this.chunks, { type: "application/octet-stream" }));
  }
};

// node_modules/postal-mime/src/qp-decoder.js
var VALID_QP_REGEX = /^=[a-f0-9]{2}$/i;
var QP_SPLIT_REGEX = /(?==[a-f0-9]{2})/i;
var SOFT_LINE_BREAK_REGEX = /=\r?\n/g;
var PARTIAL_QP_ENDING_REGEX = /=[a-fA-F0-9]?$/;
var QPDecoder = class {
  static {
    __name(this, "QPDecoder");
  }
  constructor(opts) {
    opts = opts || {};
    this.decoder = opts.decoder || new TextDecoder();
    this.maxChunkSize = 100 * 1024;
    this.remainder = "";
    this.chunks = [];
  }
  decodeQPBytes(encodedBytes) {
    let buf = new ArrayBuffer(encodedBytes.length);
    let dataView = new DataView(buf);
    for (let i = 0, len = encodedBytes.length; i < len; i++) {
      dataView.setUint8(i, parseInt(encodedBytes[i], 16));
    }
    return buf;
  }
  decodeChunks(str) {
    str = str.replace(SOFT_LINE_BREAK_REGEX, "");
    let list = str.split(QP_SPLIT_REGEX);
    let encodedBytes = [];
    for (let part of list) {
      if (part.charAt(0) !== "=") {
        if (encodedBytes.length) {
          this.chunks.push(this.decodeQPBytes(encodedBytes));
          encodedBytes = [];
        }
        this.chunks.push(part);
        continue;
      }
      if (part.length === 3) {
        if (VALID_QP_REGEX.test(part)) {
          encodedBytes.push(part.substr(1));
        } else {
          if (encodedBytes.length) {
            this.chunks.push(this.decodeQPBytes(encodedBytes));
            encodedBytes = [];
          }
          this.chunks.push(part);
        }
        continue;
      }
      if (part.length > 3) {
        const firstThree = part.substr(0, 3);
        if (VALID_QP_REGEX.test(firstThree)) {
          encodedBytes.push(part.substr(1, 2));
          this.chunks.push(this.decodeQPBytes(encodedBytes));
          encodedBytes = [];
          part = part.substr(3);
          this.chunks.push(part);
        } else {
          if (encodedBytes.length) {
            this.chunks.push(this.decodeQPBytes(encodedBytes));
            encodedBytes = [];
          }
          this.chunks.push(part);
        }
      }
    }
    if (encodedBytes.length) {
      this.chunks.push(this.decodeQPBytes(encodedBytes));
    }
  }
  update(buffer) {
    let str = this.decoder.decode(buffer) + "\n";
    str = this.remainder + str;
    if (str.length < this.maxChunkSize) {
      this.remainder = str;
      return;
    }
    this.remainder = "";
    let partialEnding = str.match(PARTIAL_QP_ENDING_REGEX);
    if (partialEnding) {
      if (partialEnding.index === 0) {
        this.remainder = str;
        return;
      }
      this.remainder = str.substr(partialEnding.index);
      str = str.substr(0, partialEnding.index);
    }
    this.decodeChunks(str);
  }
  finalize() {
    if (this.remainder.length) {
      this.decodeChunks(this.remainder);
      this.remainder = "";
    }
    return blobToArrayBuffer(new Blob(this.chunks, { type: "application/octet-stream" }));
  }
};

// node_modules/postal-mime/src/mime-node.js
var defaultDecoder = getDecoder();
var MimeNode = class {
  static {
    __name(this, "MimeNode");
  }
  constructor(options) {
    this.options = options || {};
    this.postalMime = this.options.postalMime;
    this.root = !!this.options.parentNode;
    this.childNodes = [];
    if (this.options.parentNode) {
      this.parentNode = this.options.parentNode;
      this.depth = this.parentNode.depth + 1;
      if (this.depth > this.options.maxNestingDepth) {
        throw new Error(`Maximum MIME nesting depth of ${this.options.maxNestingDepth} levels exceeded`);
      }
      this.options.parentNode.childNodes.push(this);
    } else {
      this.depth = 0;
    }
    this.state = "header";
    this.headerLines = [];
    this.headerSize = 0;
    const parentMultipartType = this.options.parentMultipartType || null;
    const defaultContentType = parentMultipartType === "digest" ? "message/rfc822" : "text/plain";
    this.contentType = {
      value: defaultContentType,
      default: true
    };
    this.contentTransferEncoding = {
      value: "8bit"
    };
    this.contentDisposition = {
      value: ""
    };
    this.headers = [];
    this.contentDecoder = false;
  }
  setupContentDecoder(transferEncoding) {
    if (/base64/i.test(transferEncoding)) {
      this.contentDecoder = new Base64Decoder();
    } else if (/quoted-printable/i.test(transferEncoding)) {
      this.contentDecoder = new QPDecoder({ decoder: getDecoder(this.contentType.parsed.params.charset) });
    } else {
      this.contentDecoder = new PassThroughDecoder();
    }
  }
  async finalize() {
    if (this.state === "finished") {
      return;
    }
    if (this.state === "header") {
      this.processHeaders();
    }
    let boundaries = this.postalMime.boundaries;
    for (let i = boundaries.length - 1; i >= 0; i--) {
      let boundary = boundaries[i];
      if (boundary.node === this) {
        boundaries.splice(i, 1);
        break;
      }
    }
    await this.finalizeChildNodes();
    this.content = this.contentDecoder ? await this.contentDecoder.finalize() : null;
    this.contentDecoder = false;
    this.state = "finished";
  }
  async finalizeChildNodes() {
    for (let childNode of this.childNodes) {
      await childNode.finalize();
    }
  }
  // Strip RFC 822 comments (parenthesized text) from structured header values
  stripComments(str) {
    let result = "";
    let depth = 0;
    let escaped = false;
    let inQuote = false;
    for (let i = 0; i < str.length; i++) {
      const chr = str.charAt(i);
      if (escaped) {
        if (depth === 0) {
          result += chr;
        }
        escaped = false;
        continue;
      }
      if (chr === "\\") {
        escaped = true;
        if (depth === 0) {
          result += chr;
        }
        continue;
      }
      if (chr === '"' && depth === 0) {
        inQuote = !inQuote;
        result += chr;
        continue;
      }
      if (!inQuote) {
        if (chr === "(") {
          depth++;
          continue;
        }
        if (chr === ")" && depth > 0) {
          depth--;
          continue;
        }
      }
      if (depth === 0) {
        result += chr;
      }
    }
    return result;
  }
  parseStructuredHeader(str) {
    str = this.stripComments(str);
    let response = {
      value: false,
      params: {}
    };
    let key = false;
    let value = "";
    let stage = "value";
    let quote = false;
    let escaped = false;
    let chr;
    for (let i = 0, len = str.length; i < len; i++) {
      chr = str.charAt(i);
      switch (stage) {
        case "key":
          if (chr === "=") {
            key = value.trim().toLowerCase();
            stage = "value";
            value = "";
            break;
          }
          value += chr;
          break;
        case "value":
          if (escaped) {
            value += chr;
          } else if (chr === "\\") {
            escaped = true;
            continue;
          } else if (quote && chr === quote) {
            quote = false;
          } else if (!quote && chr === '"') {
            quote = chr;
          } else if (!quote && chr === ";") {
            if (key === false) {
              response.value = value.trim();
            } else {
              response.params[key] = value.trim();
            }
            stage = "key";
            value = "";
          } else {
            value += chr;
          }
          escaped = false;
          break;
      }
    }
    value = value.trim();
    if (stage === "value") {
      if (key === false) {
        response.value = value;
      } else {
        response.params[key] = value;
      }
    } else if (value) {
      response.params[value.toLowerCase()] = "";
    }
    if (response.value) {
      response.value = response.value.toLowerCase();
    }
    decodeParameterValueContinuations(response);
    return response;
  }
  decodeFlowedText(str, delSp) {
    return str.split(/\r?\n/).reduce((previousValue, currentValue) => {
      if (previousValue.endsWith(" ") && previousValue !== "-- " && !previousValue.endsWith("\n-- ")) {
        if (delSp) {
          return previousValue.slice(0, -1) + currentValue;
        } else {
          return previousValue + currentValue;
        }
      } else {
        return previousValue + "\n" + currentValue;
      }
    }).replace(/^ /gm, "");
  }
  getTextContent() {
    if (!this.content) {
      return "";
    }
    let str = getDecoder(this.contentType.parsed.params.charset).decode(this.content);
    if (/^flowed$/i.test(this.contentType.parsed.params.format)) {
      str = this.decodeFlowedText(str, /^yes$/i.test(this.contentType.parsed.params.delsp));
    }
    return str;
  }
  processHeaders() {
    for (let i = this.headerLines.length - 1; i >= 0; i--) {
      let line = this.headerLines[i];
      if (i && /^\s/.test(line)) {
        this.headerLines[i - 1] += "\n" + line;
        this.headerLines.splice(i, 1);
      }
    }
    this.rawHeaderLines = [];
    for (let i = this.headerLines.length - 1; i >= 0; i--) {
      let rawLine = this.headerLines[i];
      let sep = rawLine.indexOf(":");
      let rawKey = sep < 0 ? rawLine.trim() : rawLine.substr(0, sep).trim();
      this.rawHeaderLines.push({
        key: rawKey.toLowerCase(),
        line: rawLine
      });
      let normalizedLine = rawLine.replace(/\s+/g, " ");
      sep = normalizedLine.indexOf(":");
      let key = sep < 0 ? normalizedLine.trim() : normalizedLine.substr(0, sep).trim();
      let value = sep < 0 ? "" : normalizedLine.substr(sep + 1).trim();
      this.headers.push({ key: key.toLowerCase(), originalKey: key, value });
      switch (key.toLowerCase()) {
        case "content-type":
          if (this.contentType.default) {
            this.contentType = { value, parsed: {} };
          }
          break;
        case "content-transfer-encoding":
          this.contentTransferEncoding = { value, parsed: {} };
          break;
        case "content-disposition":
          this.contentDisposition = { value, parsed: {} };
          break;
        case "content-id":
          this.contentId = value;
          break;
        case "content-description":
          this.contentDescription = value;
          break;
      }
    }
    this.contentType.parsed = this.parseStructuredHeader(this.contentType.value);
    this.contentType.multipart = /^multipart\//i.test(this.contentType.parsed.value) ? this.contentType.parsed.value.substr(this.contentType.parsed.value.indexOf("/") + 1) : false;
    if (this.contentType.multipart && this.contentType.parsed.params.boundary) {
      this.postalMime.boundaries.push({
        value: textEncoder.encode(this.contentType.parsed.params.boundary),
        node: this
      });
    }
    this.contentDisposition.parsed = this.parseStructuredHeader(this.contentDisposition.value);
    this.contentTransferEncoding.encoding = this.contentTransferEncoding.value.toLowerCase().split(/[^\w-]/).shift();
    this.setupContentDecoder(this.contentTransferEncoding.encoding);
  }
  feed(line) {
    switch (this.state) {
      case "header":
        if (!line.length) {
          this.state = "body";
          return this.processHeaders();
        }
        this.headerSize += line.length;
        if (this.headerSize > this.options.maxHeadersSize) {
          let error = new Error(`Maximum header size of ${this.options.maxHeadersSize} bytes exceeded`);
          throw error;
        }
        this.headerLines.push(defaultDecoder.decode(line));
        break;
      case "body": {
        this.contentDecoder.update(line);
      }
    }
  }
};

// node_modules/postal-mime/src/html-entities.js
var htmlEntities = {
  "&AElig": "\xC6",
  "&AElig;": "\xC6",
  "&AMP": "&",
  "&AMP;": "&",
  "&Aacute": "\xC1",
  "&Aacute;": "\xC1",
  "&Abreve;": "\u0102",
  "&Acirc": "\xC2",
  "&Acirc;": "\xC2",
  "&Acy;": "\u0410",
  "&Afr;": "\u{1D504}",
  "&Agrave": "\xC0",
  "&Agrave;": "\xC0",
  "&Alpha;": "\u0391",
  "&Amacr;": "\u0100",
  "&And;": "\u2A53",
  "&Aogon;": "\u0104",
  "&Aopf;": "\u{1D538}",
  "&ApplyFunction;": "\u2061",
  "&Aring": "\xC5",
  "&Aring;": "\xC5",
  "&Ascr;": "\u{1D49C}",
  "&Assign;": "\u2254",
  "&Atilde": "\xC3",
  "&Atilde;": "\xC3",
  "&Auml": "\xC4",
  "&Auml;": "\xC4",
  "&Backslash;": "\u2216",
  "&Barv;": "\u2AE7",
  "&Barwed;": "\u2306",
  "&Bcy;": "\u0411",
  "&Because;": "\u2235",
  "&Bernoullis;": "\u212C",
  "&Beta;": "\u0392",
  "&Bfr;": "\u{1D505}",
  "&Bopf;": "\u{1D539}",
  "&Breve;": "\u02D8",
  "&Bscr;": "\u212C",
  "&Bumpeq;": "\u224E",
  "&CHcy;": "\u0427",
  "&COPY": "\xA9",
  "&COPY;": "\xA9",
  "&Cacute;": "\u0106",
  "&Cap;": "\u22D2",
  "&CapitalDifferentialD;": "\u2145",
  "&Cayleys;": "\u212D",
  "&Ccaron;": "\u010C",
  "&Ccedil": "\xC7",
  "&Ccedil;": "\xC7",
  "&Ccirc;": "\u0108",
  "&Cconint;": "\u2230",
  "&Cdot;": "\u010A",
  "&Cedilla;": "\xB8",
  "&CenterDot;": "\xB7",
  "&Cfr;": "\u212D",
  "&Chi;": "\u03A7",
  "&CircleDot;": "\u2299",
  "&CircleMinus;": "\u2296",
  "&CirclePlus;": "\u2295",
  "&CircleTimes;": "\u2297",
  "&ClockwiseContourIntegral;": "\u2232",
  "&CloseCurlyDoubleQuote;": "\u201D",
  "&CloseCurlyQuote;": "\u2019",
  "&Colon;": "\u2237",
  "&Colone;": "\u2A74",
  "&Congruent;": "\u2261",
  "&Conint;": "\u222F",
  "&ContourIntegral;": "\u222E",
  "&Copf;": "\u2102",
  "&Coproduct;": "\u2210",
  "&CounterClockwiseContourIntegral;": "\u2233",
  "&Cross;": "\u2A2F",
  "&Cscr;": "\u{1D49E}",
  "&Cup;": "\u22D3",
  "&CupCap;": "\u224D",
  "&DD;": "\u2145",
  "&DDotrahd;": "\u2911",
  "&DJcy;": "\u0402",
  "&DScy;": "\u0405",
  "&DZcy;": "\u040F",
  "&Dagger;": "\u2021",
  "&Darr;": "\u21A1",
  "&Dashv;": "\u2AE4",
  "&Dcaron;": "\u010E",
  "&Dcy;": "\u0414",
  "&Del;": "\u2207",
  "&Delta;": "\u0394",
  "&Dfr;": "\u{1D507}",
  "&DiacriticalAcute;": "\xB4",
  "&DiacriticalDot;": "\u02D9",
  "&DiacriticalDoubleAcute;": "\u02DD",
  "&DiacriticalGrave;": "`",
  "&DiacriticalTilde;": "\u02DC",
  "&Diamond;": "\u22C4",
  "&DifferentialD;": "\u2146",
  "&Dopf;": "\u{1D53B}",
  "&Dot;": "\xA8",
  "&DotDot;": "\u20DC",
  "&DotEqual;": "\u2250",
  "&DoubleContourIntegral;": "\u222F",
  "&DoubleDot;": "\xA8",
  "&DoubleDownArrow;": "\u21D3",
  "&DoubleLeftArrow;": "\u21D0",
  "&DoubleLeftRightArrow;": "\u21D4",
  "&DoubleLeftTee;": "\u2AE4",
  "&DoubleLongLeftArrow;": "\u27F8",
  "&DoubleLongLeftRightArrow;": "\u27FA",
  "&DoubleLongRightArrow;": "\u27F9",
  "&DoubleRightArrow;": "\u21D2",
  "&DoubleRightTee;": "\u22A8",
  "&DoubleUpArrow;": "\u21D1",
  "&DoubleUpDownArrow;": "\u21D5",
  "&DoubleVerticalBar;": "\u2225",
  "&DownArrow;": "\u2193",
  "&DownArrowBar;": "\u2913",
  "&DownArrowUpArrow;": "\u21F5",
  "&DownBreve;": "\u0311",
  "&DownLeftRightVector;": "\u2950",
  "&DownLeftTeeVector;": "\u295E",
  "&DownLeftVector;": "\u21BD",
  "&DownLeftVectorBar;": "\u2956",
  "&DownRightTeeVector;": "\u295F",
  "&DownRightVector;": "\u21C1",
  "&DownRightVectorBar;": "\u2957",
  "&DownTee;": "\u22A4",
  "&DownTeeArrow;": "\u21A7",
  "&Downarrow;": "\u21D3",
  "&Dscr;": "\u{1D49F}",
  "&Dstrok;": "\u0110",
  "&ENG;": "\u014A",
  "&ETH": "\xD0",
  "&ETH;": "\xD0",
  "&Eacute": "\xC9",
  "&Eacute;": "\xC9",
  "&Ecaron;": "\u011A",
  "&Ecirc": "\xCA",
  "&Ecirc;": "\xCA",
  "&Ecy;": "\u042D",
  "&Edot;": "\u0116",
  "&Efr;": "\u{1D508}",
  "&Egrave": "\xC8",
  "&Egrave;": "\xC8",
  "&Element;": "\u2208",
  "&Emacr;": "\u0112",
  "&EmptySmallSquare;": "\u25FB",
  "&EmptyVerySmallSquare;": "\u25AB",
  "&Eogon;": "\u0118",
  "&Eopf;": "\u{1D53C}",
  "&Epsilon;": "\u0395",
  "&Equal;": "\u2A75",
  "&EqualTilde;": "\u2242",
  "&Equilibrium;": "\u21CC",
  "&Escr;": "\u2130",
  "&Esim;": "\u2A73",
  "&Eta;": "\u0397",
  "&Euml": "\xCB",
  "&Euml;": "\xCB",
  "&Exists;": "\u2203",
  "&ExponentialE;": "\u2147",
  "&Fcy;": "\u0424",
  "&Ffr;": "\u{1D509}",
  "&FilledSmallSquare;": "\u25FC",
  "&FilledVerySmallSquare;": "\u25AA",
  "&Fopf;": "\u{1D53D}",
  "&ForAll;": "\u2200",
  "&Fouriertrf;": "\u2131",
  "&Fscr;": "\u2131",
  "&GJcy;": "\u0403",
  "&GT": ">",
  "&GT;": ">",
  "&Gamma;": "\u0393",
  "&Gammad;": "\u03DC",
  "&Gbreve;": "\u011E",
  "&Gcedil;": "\u0122",
  "&Gcirc;": "\u011C",
  "&Gcy;": "\u0413",
  "&Gdot;": "\u0120",
  "&Gfr;": "\u{1D50A}",
  "&Gg;": "\u22D9",
  "&Gopf;": "\u{1D53E}",
  "&GreaterEqual;": "\u2265",
  "&GreaterEqualLess;": "\u22DB",
  "&GreaterFullEqual;": "\u2267",
  "&GreaterGreater;": "\u2AA2",
  "&GreaterLess;": "\u2277",
  "&GreaterSlantEqual;": "\u2A7E",
  "&GreaterTilde;": "\u2273",
  "&Gscr;": "\u{1D4A2}",
  "&Gt;": "\u226B",
  "&HARDcy;": "\u042A",
  "&Hacek;": "\u02C7",
  "&Hat;": "^",
  "&Hcirc;": "\u0124",
  "&Hfr;": "\u210C",
  "&HilbertSpace;": "\u210B",
  "&Hopf;": "\u210D",
  "&HorizontalLine;": "\u2500",
  "&Hscr;": "\u210B",
  "&Hstrok;": "\u0126",
  "&HumpDownHump;": "\u224E",
  "&HumpEqual;": "\u224F",
  "&IEcy;": "\u0415",
  "&IJlig;": "\u0132",
  "&IOcy;": "\u0401",
  "&Iacute": "\xCD",
  "&Iacute;": "\xCD",
  "&Icirc": "\xCE",
  "&Icirc;": "\xCE",
  "&Icy;": "\u0418",
  "&Idot;": "\u0130",
  "&Ifr;": "\u2111",
  "&Igrave": "\xCC",
  "&Igrave;": "\xCC",
  "&Im;": "\u2111",
  "&Imacr;": "\u012A",
  "&ImaginaryI;": "\u2148",
  "&Implies;": "\u21D2",
  "&Int;": "\u222C",
  "&Integral;": "\u222B",
  "&Intersection;": "\u22C2",
  "&InvisibleComma;": "\u2063",
  "&InvisibleTimes;": "\u2062",
  "&Iogon;": "\u012E",
  "&Iopf;": "\u{1D540}",
  "&Iota;": "\u0399",
  "&Iscr;": "\u2110",
  "&Itilde;": "\u0128",
  "&Iukcy;": "\u0406",
  "&Iuml": "\xCF",
  "&Iuml;": "\xCF",
  "&Jcirc;": "\u0134",
  "&Jcy;": "\u0419",
  "&Jfr;": "\u{1D50D}",
  "&Jopf;": "\u{1D541}",
  "&Jscr;": "\u{1D4A5}",
  "&Jsercy;": "\u0408",
  "&Jukcy;": "\u0404",
  "&KHcy;": "\u0425",
  "&KJcy;": "\u040C",
  "&Kappa;": "\u039A",
  "&Kcedil;": "\u0136",
  "&Kcy;": "\u041A",
  "&Kfr;": "\u{1D50E}",
  "&Kopf;": "\u{1D542}",
  "&Kscr;": "\u{1D4A6}",
  "&LJcy;": "\u0409",
  "&LT": "<",
  "&LT;": "<",
  "&Lacute;": "\u0139",
  "&Lambda;": "\u039B",
  "&Lang;": "\u27EA",
  "&Laplacetrf;": "\u2112",
  "&Larr;": "\u219E",
  "&Lcaron;": "\u013D",
  "&Lcedil;": "\u013B",
  "&Lcy;": "\u041B",
  "&LeftAngleBracket;": "\u27E8",
  "&LeftArrow;": "\u2190",
  "&LeftArrowBar;": "\u21E4",
  "&LeftArrowRightArrow;": "\u21C6",
  "&LeftCeiling;": "\u2308",
  "&LeftDoubleBracket;": "\u27E6",
  "&LeftDownTeeVector;": "\u2961",
  "&LeftDownVector;": "\u21C3",
  "&LeftDownVectorBar;": "\u2959",
  "&LeftFloor;": "\u230A",
  "&LeftRightArrow;": "\u2194",
  "&LeftRightVector;": "\u294E",
  "&LeftTee;": "\u22A3",
  "&LeftTeeArrow;": "\u21A4",
  "&LeftTeeVector;": "\u295A",
  "&LeftTriangle;": "\u22B2",
  "&LeftTriangleBar;": "\u29CF",
  "&LeftTriangleEqual;": "\u22B4",
  "&LeftUpDownVector;": "\u2951",
  "&LeftUpTeeVector;": "\u2960",
  "&LeftUpVector;": "\u21BF",
  "&LeftUpVectorBar;": "\u2958",
  "&LeftVector;": "\u21BC",
  "&LeftVectorBar;": "\u2952",
  "&Leftarrow;": "\u21D0",
  "&Leftrightarrow;": "\u21D4",
  "&LessEqualGreater;": "\u22DA",
  "&LessFullEqual;": "\u2266",
  "&LessGreater;": "\u2276",
  "&LessLess;": "\u2AA1",
  "&LessSlantEqual;": "\u2A7D",
  "&LessTilde;": "\u2272",
  "&Lfr;": "\u{1D50F}",
  "&Ll;": "\u22D8",
  "&Lleftarrow;": "\u21DA",
  "&Lmidot;": "\u013F",
  "&LongLeftArrow;": "\u27F5",
  "&LongLeftRightArrow;": "\u27F7",
  "&LongRightArrow;": "\u27F6",
  "&Longleftarrow;": "\u27F8",
  "&Longleftrightarrow;": "\u27FA",
  "&Longrightarrow;": "\u27F9",
  "&Lopf;": "\u{1D543}",
  "&LowerLeftArrow;": "\u2199",
  "&LowerRightArrow;": "\u2198",
  "&Lscr;": "\u2112",
  "&Lsh;": "\u21B0",
  "&Lstrok;": "\u0141",
  "&Lt;": "\u226A",
  "&Map;": "\u2905",
  "&Mcy;": "\u041C",
  "&MediumSpace;": "\u205F",
  "&Mellintrf;": "\u2133",
  "&Mfr;": "\u{1D510}",
  "&MinusPlus;": "\u2213",
  "&Mopf;": "\u{1D544}",
  "&Mscr;": "\u2133",
  "&Mu;": "\u039C",
  "&NJcy;": "\u040A",
  "&Nacute;": "\u0143",
  "&Ncaron;": "\u0147",
  "&Ncedil;": "\u0145",
  "&Ncy;": "\u041D",
  "&NegativeMediumSpace;": "\u200B",
  "&NegativeThickSpace;": "\u200B",
  "&NegativeThinSpace;": "\u200B",
  "&NegativeVeryThinSpace;": "\u200B",
  "&NestedGreaterGreater;": "\u226B",
  "&NestedLessLess;": "\u226A",
  "&NewLine;": "\n",
  "&Nfr;": "\u{1D511}",
  "&NoBreak;": "\u2060",
  "&NonBreakingSpace;": "\xA0",
  "&Nopf;": "\u2115",
  "&Not;": "\u2AEC",
  "&NotCongruent;": "\u2262",
  "&NotCupCap;": "\u226D",
  "&NotDoubleVerticalBar;": "\u2226",
  "&NotElement;": "\u2209",
  "&NotEqual;": "\u2260",
  "&NotEqualTilde;": "\u2242\u0338",
  "&NotExists;": "\u2204",
  "&NotGreater;": "\u226F",
  "&NotGreaterEqual;": "\u2271",
  "&NotGreaterFullEqual;": "\u2267\u0338",
  "&NotGreaterGreater;": "\u226B\u0338",
  "&NotGreaterLess;": "\u2279",
  "&NotGreaterSlantEqual;": "\u2A7E\u0338",
  "&NotGreaterTilde;": "\u2275",
  "&NotHumpDownHump;": "\u224E\u0338",
  "&NotHumpEqual;": "\u224F\u0338",
  "&NotLeftTriangle;": "\u22EA",
  "&NotLeftTriangleBar;": "\u29CF\u0338",
  "&NotLeftTriangleEqual;": "\u22EC",
  "&NotLess;": "\u226E",
  "&NotLessEqual;": "\u2270",
  "&NotLessGreater;": "\u2278",
  "&NotLessLess;": "\u226A\u0338",
  "&NotLessSlantEqual;": "\u2A7D\u0338",
  "&NotLessTilde;": "\u2274",
  "&NotNestedGreaterGreater;": "\u2AA2\u0338",
  "&NotNestedLessLess;": "\u2AA1\u0338",
  "&NotPrecedes;": "\u2280",
  "&NotPrecedesEqual;": "\u2AAF\u0338",
  "&NotPrecedesSlantEqual;": "\u22E0",
  "&NotReverseElement;": "\u220C",
  "&NotRightTriangle;": "\u22EB",
  "&NotRightTriangleBar;": "\u29D0\u0338",
  "&NotRightTriangleEqual;": "\u22ED",
  "&NotSquareSubset;": "\u228F\u0338",
  "&NotSquareSubsetEqual;": "\u22E2",
  "&NotSquareSuperset;": "\u2290\u0338",
  "&NotSquareSupersetEqual;": "\u22E3",
  "&NotSubset;": "\u2282\u20D2",
  "&NotSubsetEqual;": "\u2288",
  "&NotSucceeds;": "\u2281",
  "&NotSucceedsEqual;": "\u2AB0\u0338",
  "&NotSucceedsSlantEqual;": "\u22E1",
  "&NotSucceedsTilde;": "\u227F\u0338",
  "&NotSuperset;": "\u2283\u20D2",
  "&NotSupersetEqual;": "\u2289",
  "&NotTilde;": "\u2241",
  "&NotTildeEqual;": "\u2244",
  "&NotTildeFullEqual;": "\u2247",
  "&NotTildeTilde;": "\u2249",
  "&NotVerticalBar;": "\u2224",
  "&Nscr;": "\u{1D4A9}",
  "&Ntilde": "\xD1",
  "&Ntilde;": "\xD1",
  "&Nu;": "\u039D",
  "&OElig;": "\u0152",
  "&Oacute": "\xD3",
  "&Oacute;": "\xD3",
  "&Ocirc": "\xD4",
  "&Ocirc;": "\xD4",
  "&Ocy;": "\u041E",
  "&Odblac;": "\u0150",
  "&Ofr;": "\u{1D512}",
  "&Ograve": "\xD2",
  "&Ograve;": "\xD2",
  "&Omacr;": "\u014C",
  "&Omega;": "\u03A9",
  "&Omicron;": "\u039F",
  "&Oopf;": "\u{1D546}",
  "&OpenCurlyDoubleQuote;": "\u201C",
  "&OpenCurlyQuote;": "\u2018",
  "&Or;": "\u2A54",
  "&Oscr;": "\u{1D4AA}",
  "&Oslash": "\xD8",
  "&Oslash;": "\xD8",
  "&Otilde": "\xD5",
  "&Otilde;": "\xD5",
  "&Otimes;": "\u2A37",
  "&Ouml": "\xD6",
  "&Ouml;": "\xD6",
  "&OverBar;": "\u203E",
  "&OverBrace;": "\u23DE",
  "&OverBracket;": "\u23B4",
  "&OverParenthesis;": "\u23DC",
  "&PartialD;": "\u2202",
  "&Pcy;": "\u041F",
  "&Pfr;": "\u{1D513}",
  "&Phi;": "\u03A6",
  "&Pi;": "\u03A0",
  "&PlusMinus;": "\xB1",
  "&Poincareplane;": "\u210C",
  "&Popf;": "\u2119",
  "&Pr;": "\u2ABB",
  "&Precedes;": "\u227A",
  "&PrecedesEqual;": "\u2AAF",
  "&PrecedesSlantEqual;": "\u227C",
  "&PrecedesTilde;": "\u227E",
  "&Prime;": "\u2033",
  "&Product;": "\u220F",
  "&Proportion;": "\u2237",
  "&Proportional;": "\u221D",
  "&Pscr;": "\u{1D4AB}",
  "&Psi;": "\u03A8",
  "&QUOT": '"',
  "&QUOT;": '"',
  "&Qfr;": "\u{1D514}",
  "&Qopf;": "\u211A",
  "&Qscr;": "\u{1D4AC}",
  "&RBarr;": "\u2910",
  "&REG": "\xAE",
  "&REG;": "\xAE",
  "&Racute;": "\u0154",
  "&Rang;": "\u27EB",
  "&Rarr;": "\u21A0",
  "&Rarrtl;": "\u2916",
  "&Rcaron;": "\u0158",
  "&Rcedil;": "\u0156",
  "&Rcy;": "\u0420",
  "&Re;": "\u211C",
  "&ReverseElement;": "\u220B",
  "&ReverseEquilibrium;": "\u21CB",
  "&ReverseUpEquilibrium;": "\u296F",
  "&Rfr;": "\u211C",
  "&Rho;": "\u03A1",
  "&RightAngleBracket;": "\u27E9",
  "&RightArrow;": "\u2192",
  "&RightArrowBar;": "\u21E5",
  "&RightArrowLeftArrow;": "\u21C4",
  "&RightCeiling;": "\u2309",
  "&RightDoubleBracket;": "\u27E7",
  "&RightDownTeeVector;": "\u295D",
  "&RightDownVector;": "\u21C2",
  "&RightDownVectorBar;": "\u2955",
  "&RightFloor;": "\u230B",
  "&RightTee;": "\u22A2",
  "&RightTeeArrow;": "\u21A6",
  "&RightTeeVector;": "\u295B",
  "&RightTriangle;": "\u22B3",
  "&RightTriangleBar;": "\u29D0",
  "&RightTriangleEqual;": "\u22B5",
  "&RightUpDownVector;": "\u294F",
  "&RightUpTeeVector;": "\u295C",
  "&RightUpVector;": "\u21BE",
  "&RightUpVectorBar;": "\u2954",
  "&RightVector;": "\u21C0",
  "&RightVectorBar;": "\u2953",
  "&Rightarrow;": "\u21D2",
  "&Ropf;": "\u211D",
  "&RoundImplies;": "\u2970",
  "&Rrightarrow;": "\u21DB",
  "&Rscr;": "\u211B",
  "&Rsh;": "\u21B1",
  "&RuleDelayed;": "\u29F4",
  "&SHCHcy;": "\u0429",
  "&SHcy;": "\u0428",
  "&SOFTcy;": "\u042C",
  "&Sacute;": "\u015A",
  "&Sc;": "\u2ABC",
  "&Scaron;": "\u0160",
  "&Scedil;": "\u015E",
  "&Scirc;": "\u015C",
  "&Scy;": "\u0421",
  "&Sfr;": "\u{1D516}",
  "&ShortDownArrow;": "\u2193",
  "&ShortLeftArrow;": "\u2190",
  "&ShortRightArrow;": "\u2192",
  "&ShortUpArrow;": "\u2191",
  "&Sigma;": "\u03A3",
  "&SmallCircle;": "\u2218",
  "&Sopf;": "\u{1D54A}",
  "&Sqrt;": "\u221A",
  "&Square;": "\u25A1",
  "&SquareIntersection;": "\u2293",
  "&SquareSubset;": "\u228F",
  "&SquareSubsetEqual;": "\u2291",
  "&SquareSuperset;": "\u2290",
  "&SquareSupersetEqual;": "\u2292",
  "&SquareUnion;": "\u2294",
  "&Sscr;": "\u{1D4AE}",
  "&Star;": "\u22C6",
  "&Sub;": "\u22D0",
  "&Subset;": "\u22D0",
  "&SubsetEqual;": "\u2286",
  "&Succeeds;": "\u227B",
  "&SucceedsEqual;": "\u2AB0",
  "&SucceedsSlantEqual;": "\u227D",
  "&SucceedsTilde;": "\u227F",
  "&SuchThat;": "\u220B",
  "&Sum;": "\u2211",
  "&Sup;": "\u22D1",
  "&Superset;": "\u2283",
  "&SupersetEqual;": "\u2287",
  "&Supset;": "\u22D1",
  "&THORN": "\xDE",
  "&THORN;": "\xDE",
  "&TRADE;": "\u2122",
  "&TSHcy;": "\u040B",
  "&TScy;": "\u0426",
  "&Tab;": "	",
  "&Tau;": "\u03A4",
  "&Tcaron;": "\u0164",
  "&Tcedil;": "\u0162",
  "&Tcy;": "\u0422",
  "&Tfr;": "\u{1D517}",
  "&Therefore;": "\u2234",
  "&Theta;": "\u0398",
  "&ThickSpace;": "\u205F\u200A",
  "&ThinSpace;": "\u2009",
  "&Tilde;": "\u223C",
  "&TildeEqual;": "\u2243",
  "&TildeFullEqual;": "\u2245",
  "&TildeTilde;": "\u2248",
  "&Topf;": "\u{1D54B}",
  "&TripleDot;": "\u20DB",
  "&Tscr;": "\u{1D4AF}",
  "&Tstrok;": "\u0166",
  "&Uacute": "\xDA",
  "&Uacute;": "\xDA",
  "&Uarr;": "\u219F",
  "&Uarrocir;": "\u2949",
  "&Ubrcy;": "\u040E",
  "&Ubreve;": "\u016C",
  "&Ucirc": "\xDB",
  "&Ucirc;": "\xDB",
  "&Ucy;": "\u0423",
  "&Udblac;": "\u0170",
  "&Ufr;": "\u{1D518}",
  "&Ugrave": "\xD9",
  "&Ugrave;": "\xD9",
  "&Umacr;": "\u016A",
  "&UnderBar;": "_",
  "&UnderBrace;": "\u23DF",
  "&UnderBracket;": "\u23B5",
  "&UnderParenthesis;": "\u23DD",
  "&Union;": "\u22C3",
  "&UnionPlus;": "\u228E",
  "&Uogon;": "\u0172",
  "&Uopf;": "\u{1D54C}",
  "&UpArrow;": "\u2191",
  "&UpArrowBar;": "\u2912",
  "&UpArrowDownArrow;": "\u21C5",
  "&UpDownArrow;": "\u2195",
  "&UpEquilibrium;": "\u296E",
  "&UpTee;": "\u22A5",
  "&UpTeeArrow;": "\u21A5",
  "&Uparrow;": "\u21D1",
  "&Updownarrow;": "\u21D5",
  "&UpperLeftArrow;": "\u2196",
  "&UpperRightArrow;": "\u2197",
  "&Upsi;": "\u03D2",
  "&Upsilon;": "\u03A5",
  "&Uring;": "\u016E",
  "&Uscr;": "\u{1D4B0}",
  "&Utilde;": "\u0168",
  "&Uuml": "\xDC",
  "&Uuml;": "\xDC",
  "&VDash;": "\u22AB",
  "&Vbar;": "\u2AEB",
  "&Vcy;": "\u0412",
  "&Vdash;": "\u22A9",
  "&Vdashl;": "\u2AE6",
  "&Vee;": "\u22C1",
  "&Verbar;": "\u2016",
  "&Vert;": "\u2016",
  "&VerticalBar;": "\u2223",
  "&VerticalLine;": "|",
  "&VerticalSeparator;": "\u2758",
  "&VerticalTilde;": "\u2240",
  "&VeryThinSpace;": "\u200A",
  "&Vfr;": "\u{1D519}",
  "&Vopf;": "\u{1D54D}",
  "&Vscr;": "\u{1D4B1}",
  "&Vvdash;": "\u22AA",
  "&Wcirc;": "\u0174",
  "&Wedge;": "\u22C0",
  "&Wfr;": "\u{1D51A}",
  "&Wopf;": "\u{1D54E}",
  "&Wscr;": "\u{1D4B2}",
  "&Xfr;": "\u{1D51B}",
  "&Xi;": "\u039E",
  "&Xopf;": "\u{1D54F}",
  "&Xscr;": "\u{1D4B3}",
  "&YAcy;": "\u042F",
  "&YIcy;": "\u0407",
  "&YUcy;": "\u042E",
  "&Yacute": "\xDD",
  "&Yacute;": "\xDD",
  "&Ycirc;": "\u0176",
  "&Ycy;": "\u042B",
  "&Yfr;": "\u{1D51C}",
  "&Yopf;": "\u{1D550}",
  "&Yscr;": "\u{1D4B4}",
  "&Yuml;": "\u0178",
  "&ZHcy;": "\u0416",
  "&Zacute;": "\u0179",
  "&Zcaron;": "\u017D",
  "&Zcy;": "\u0417",
  "&Zdot;": "\u017B",
  "&ZeroWidthSpace;": "\u200B",
  "&Zeta;": "\u0396",
  "&Zfr;": "\u2128",
  "&Zopf;": "\u2124",
  "&Zscr;": "\u{1D4B5}",
  "&aacute": "\xE1",
  "&aacute;": "\xE1",
  "&abreve;": "\u0103",
  "&ac;": "\u223E",
  "&acE;": "\u223E\u0333",
  "&acd;": "\u223F",
  "&acirc": "\xE2",
  "&acirc;": "\xE2",
  "&acute": "\xB4",
  "&acute;": "\xB4",
  "&acy;": "\u0430",
  "&aelig": "\xE6",
  "&aelig;": "\xE6",
  "&af;": "\u2061",
  "&afr;": "\u{1D51E}",
  "&agrave": "\xE0",
  "&agrave;": "\xE0",
  "&alefsym;": "\u2135",
  "&aleph;": "\u2135",
  "&alpha;": "\u03B1",
  "&amacr;": "\u0101",
  "&amalg;": "\u2A3F",
  "&amp": "&",
  "&amp;": "&",
  "&and;": "\u2227",
  "&andand;": "\u2A55",
  "&andd;": "\u2A5C",
  "&andslope;": "\u2A58",
  "&andv;": "\u2A5A",
  "&ang;": "\u2220",
  "&ange;": "\u29A4",
  "&angle;": "\u2220",
  "&angmsd;": "\u2221",
  "&angmsdaa;": "\u29A8",
  "&angmsdab;": "\u29A9",
  "&angmsdac;": "\u29AA",
  "&angmsdad;": "\u29AB",
  "&angmsdae;": "\u29AC",
  "&angmsdaf;": "\u29AD",
  "&angmsdag;": "\u29AE",
  "&angmsdah;": "\u29AF",
  "&angrt;": "\u221F",
  "&angrtvb;": "\u22BE",
  "&angrtvbd;": "\u299D",
  "&angsph;": "\u2222",
  "&angst;": "\xC5",
  "&angzarr;": "\u237C",
  "&aogon;": "\u0105",
  "&aopf;": "\u{1D552}",
  "&ap;": "\u2248",
  "&apE;": "\u2A70",
  "&apacir;": "\u2A6F",
  "&ape;": "\u224A",
  "&apid;": "\u224B",
  "&apos;": "'",
  "&approx;": "\u2248",
  "&approxeq;": "\u224A",
  "&aring": "\xE5",
  "&aring;": "\xE5",
  "&ascr;": "\u{1D4B6}",
  "&ast;": "*",
  "&asymp;": "\u2248",
  "&asympeq;": "\u224D",
  "&atilde": "\xE3",
  "&atilde;": "\xE3",
  "&auml": "\xE4",
  "&auml;": "\xE4",
  "&awconint;": "\u2233",
  "&awint;": "\u2A11",
  "&bNot;": "\u2AED",
  "&backcong;": "\u224C",
  "&backepsilon;": "\u03F6",
  "&backprime;": "\u2035",
  "&backsim;": "\u223D",
  "&backsimeq;": "\u22CD",
  "&barvee;": "\u22BD",
  "&barwed;": "\u2305",
  "&barwedge;": "\u2305",
  "&bbrk;": "\u23B5",
  "&bbrktbrk;": "\u23B6",
  "&bcong;": "\u224C",
  "&bcy;": "\u0431",
  "&bdquo;": "\u201E",
  "&becaus;": "\u2235",
  "&because;": "\u2235",
  "&bemptyv;": "\u29B0",
  "&bepsi;": "\u03F6",
  "&bernou;": "\u212C",
  "&beta;": "\u03B2",
  "&beth;": "\u2136",
  "&between;": "\u226C",
  "&bfr;": "\u{1D51F}",
  "&bigcap;": "\u22C2",
  "&bigcirc;": "\u25EF",
  "&bigcup;": "\u22C3",
  "&bigodot;": "\u2A00",
  "&bigoplus;": "\u2A01",
  "&bigotimes;": "\u2A02",
  "&bigsqcup;": "\u2A06",
  "&bigstar;": "\u2605",
  "&bigtriangledown;": "\u25BD",
  "&bigtriangleup;": "\u25B3",
  "&biguplus;": "\u2A04",
  "&bigvee;": "\u22C1",
  "&bigwedge;": "\u22C0",
  "&bkarow;": "\u290D",
  "&blacklozenge;": "\u29EB",
  "&blacksquare;": "\u25AA",
  "&blacktriangle;": "\u25B4",
  "&blacktriangledown;": "\u25BE",
  "&blacktriangleleft;": "\u25C2",
  "&blacktriangleright;": "\u25B8",
  "&blank;": "\u2423",
  "&blk12;": "\u2592",
  "&blk14;": "\u2591",
  "&blk34;": "\u2593",
  "&block;": "\u2588",
  "&bne;": "=\u20E5",
  "&bnequiv;": "\u2261\u20E5",
  "&bnot;": "\u2310",
  "&bopf;": "\u{1D553}",
  "&bot;": "\u22A5",
  "&bottom;": "\u22A5",
  "&bowtie;": "\u22C8",
  "&boxDL;": "\u2557",
  "&boxDR;": "\u2554",
  "&boxDl;": "\u2556",
  "&boxDr;": "\u2553",
  "&boxH;": "\u2550",
  "&boxHD;": "\u2566",
  "&boxHU;": "\u2569",
  "&boxHd;": "\u2564",
  "&boxHu;": "\u2567",
  "&boxUL;": "\u255D",
  "&boxUR;": "\u255A",
  "&boxUl;": "\u255C",
  "&boxUr;": "\u2559",
  "&boxV;": "\u2551",
  "&boxVH;": "\u256C",
  "&boxVL;": "\u2563",
  "&boxVR;": "\u2560",
  "&boxVh;": "\u256B",
  "&boxVl;": "\u2562",
  "&boxVr;": "\u255F",
  "&boxbox;": "\u29C9",
  "&boxdL;": "\u2555",
  "&boxdR;": "\u2552",
  "&boxdl;": "\u2510",
  "&boxdr;": "\u250C",
  "&boxh;": "\u2500",
  "&boxhD;": "\u2565",
  "&boxhU;": "\u2568",
  "&boxhd;": "\u252C",
  "&boxhu;": "\u2534",
  "&boxminus;": "\u229F",
  "&boxplus;": "\u229E",
  "&boxtimes;": "\u22A0",
  "&boxuL;": "\u255B",
  "&boxuR;": "\u2558",
  "&boxul;": "\u2518",
  "&boxur;": "\u2514",
  "&boxv;": "\u2502",
  "&boxvH;": "\u256A",
  "&boxvL;": "\u2561",
  "&boxvR;": "\u255E",
  "&boxvh;": "\u253C",
  "&boxvl;": "\u2524",
  "&boxvr;": "\u251C",
  "&bprime;": "\u2035",
  "&breve;": "\u02D8",
  "&brvbar": "\xA6",
  "&brvbar;": "\xA6",
  "&bscr;": "\u{1D4B7}",
  "&bsemi;": "\u204F",
  "&bsim;": "\u223D",
  "&bsime;": "\u22CD",
  "&bsol;": "\\",
  "&bsolb;": "\u29C5",
  "&bsolhsub;": "\u27C8",
  "&bull;": "\u2022",
  "&bullet;": "\u2022",
  "&bump;": "\u224E",
  "&bumpE;": "\u2AAE",
  "&bumpe;": "\u224F",
  "&bumpeq;": "\u224F",
  "&cacute;": "\u0107",
  "&cap;": "\u2229",
  "&capand;": "\u2A44",
  "&capbrcup;": "\u2A49",
  "&capcap;": "\u2A4B",
  "&capcup;": "\u2A47",
  "&capdot;": "\u2A40",
  "&caps;": "\u2229\uFE00",
  "&caret;": "\u2041",
  "&caron;": "\u02C7",
  "&ccaps;": "\u2A4D",
  "&ccaron;": "\u010D",
  "&ccedil": "\xE7",
  "&ccedil;": "\xE7",
  "&ccirc;": "\u0109",
  "&ccups;": "\u2A4C",
  "&ccupssm;": "\u2A50",
  "&cdot;": "\u010B",
  "&cedil": "\xB8",
  "&cedil;": "\xB8",
  "&cemptyv;": "\u29B2",
  "&cent": "\xA2",
  "&cent;": "\xA2",
  "&centerdot;": "\xB7",
  "&cfr;": "\u{1D520}",
  "&chcy;": "\u0447",
  "&check;": "\u2713",
  "&checkmark;": "\u2713",
  "&chi;": "\u03C7",
  "&cir;": "\u25CB",
  "&cirE;": "\u29C3",
  "&circ;": "\u02C6",
  "&circeq;": "\u2257",
  "&circlearrowleft;": "\u21BA",
  "&circlearrowright;": "\u21BB",
  "&circledR;": "\xAE",
  "&circledS;": "\u24C8",
  "&circledast;": "\u229B",
  "&circledcirc;": "\u229A",
  "&circleddash;": "\u229D",
  "&cire;": "\u2257",
  "&cirfnint;": "\u2A10",
  "&cirmid;": "\u2AEF",
  "&cirscir;": "\u29C2",
  "&clubs;": "\u2663",
  "&clubsuit;": "\u2663",
  "&colon;": ":",
  "&colone;": "\u2254",
  "&coloneq;": "\u2254",
  "&comma;": ",",
  "&commat;": "@",
  "&comp;": "\u2201",
  "&compfn;": "\u2218",
  "&complement;": "\u2201",
  "&complexes;": "\u2102",
  "&cong;": "\u2245",
  "&congdot;": "\u2A6D",
  "&conint;": "\u222E",
  "&copf;": "\u{1D554}",
  "&coprod;": "\u2210",
  "&copy": "\xA9",
  "&copy;": "\xA9",
  "&copysr;": "\u2117",
  "&crarr;": "\u21B5",
  "&cross;": "\u2717",
  "&cscr;": "\u{1D4B8}",
  "&csub;": "\u2ACF",
  "&csube;": "\u2AD1",
  "&csup;": "\u2AD0",
  "&csupe;": "\u2AD2",
  "&ctdot;": "\u22EF",
  "&cudarrl;": "\u2938",
  "&cudarrr;": "\u2935",
  "&cuepr;": "\u22DE",
  "&cuesc;": "\u22DF",
  "&cularr;": "\u21B6",
  "&cularrp;": "\u293D",
  "&cup;": "\u222A",
  "&cupbrcap;": "\u2A48",
  "&cupcap;": "\u2A46",
  "&cupcup;": "\u2A4A",
  "&cupdot;": "\u228D",
  "&cupor;": "\u2A45",
  "&cups;": "\u222A\uFE00",
  "&curarr;": "\u21B7",
  "&curarrm;": "\u293C",
  "&curlyeqprec;": "\u22DE",
  "&curlyeqsucc;": "\u22DF",
  "&curlyvee;": "\u22CE",
  "&curlywedge;": "\u22CF",
  "&curren": "\xA4",
  "&curren;": "\xA4",
  "&curvearrowleft;": "\u21B6",
  "&curvearrowright;": "\u21B7",
  "&cuvee;": "\u22CE",
  "&cuwed;": "\u22CF",
  "&cwconint;": "\u2232",
  "&cwint;": "\u2231",
  "&cylcty;": "\u232D",
  "&dArr;": "\u21D3",
  "&dHar;": "\u2965",
  "&dagger;": "\u2020",
  "&daleth;": "\u2138",
  "&darr;": "\u2193",
  "&dash;": "\u2010",
  "&dashv;": "\u22A3",
  "&dbkarow;": "\u290F",
  "&dblac;": "\u02DD",
  "&dcaron;": "\u010F",
  "&dcy;": "\u0434",
  "&dd;": "\u2146",
  "&ddagger;": "\u2021",
  "&ddarr;": "\u21CA",
  "&ddotseq;": "\u2A77",
  "&deg": "\xB0",
  "&deg;": "\xB0",
  "&delta;": "\u03B4",
  "&demptyv;": "\u29B1",
  "&dfisht;": "\u297F",
  "&dfr;": "\u{1D521}",
  "&dharl;": "\u21C3",
  "&dharr;": "\u21C2",
  "&diam;": "\u22C4",
  "&diamond;": "\u22C4",
  "&diamondsuit;": "\u2666",
  "&diams;": "\u2666",
  "&die;": "\xA8",
  "&digamma;": "\u03DD",
  "&disin;": "\u22F2",
  "&div;": "\xF7",
  "&divide": "\xF7",
  "&divide;": "\xF7",
  "&divideontimes;": "\u22C7",
  "&divonx;": "\u22C7",
  "&djcy;": "\u0452",
  "&dlcorn;": "\u231E",
  "&dlcrop;": "\u230D",
  "&dollar;": "$",
  "&dopf;": "\u{1D555}",
  "&dot;": "\u02D9",
  "&doteq;": "\u2250",
  "&doteqdot;": "\u2251",
  "&dotminus;": "\u2238",
  "&dotplus;": "\u2214",
  "&dotsquare;": "\u22A1",
  "&doublebarwedge;": "\u2306",
  "&downarrow;": "\u2193",
  "&downdownarrows;": "\u21CA",
  "&downharpoonleft;": "\u21C3",
  "&downharpoonright;": "\u21C2",
  "&drbkarow;": "\u2910",
  "&drcorn;": "\u231F",
  "&drcrop;": "\u230C",
  "&dscr;": "\u{1D4B9}",
  "&dscy;": "\u0455",
  "&dsol;": "\u29F6",
  "&dstrok;": "\u0111",
  "&dtdot;": "\u22F1",
  "&dtri;": "\u25BF",
  "&dtrif;": "\u25BE",
  "&duarr;": "\u21F5",
  "&duhar;": "\u296F",
  "&dwangle;": "\u29A6",
  "&dzcy;": "\u045F",
  "&dzigrarr;": "\u27FF",
  "&eDDot;": "\u2A77",
  "&eDot;": "\u2251",
  "&eacute": "\xE9",
  "&eacute;": "\xE9",
  "&easter;": "\u2A6E",
  "&ecaron;": "\u011B",
  "&ecir;": "\u2256",
  "&ecirc": "\xEA",
  "&ecirc;": "\xEA",
  "&ecolon;": "\u2255",
  "&ecy;": "\u044D",
  "&edot;": "\u0117",
  "&ee;": "\u2147",
  "&efDot;": "\u2252",
  "&efr;": "\u{1D522}",
  "&eg;": "\u2A9A",
  "&egrave": "\xE8",
  "&egrave;": "\xE8",
  "&egs;": "\u2A96",
  "&egsdot;": "\u2A98",
  "&el;": "\u2A99",
  "&elinters;": "\u23E7",
  "&ell;": "\u2113",
  "&els;": "\u2A95",
  "&elsdot;": "\u2A97",
  "&emacr;": "\u0113",
  "&empty;": "\u2205",
  "&emptyset;": "\u2205",
  "&emptyv;": "\u2205",
  "&emsp13;": "\u2004",
  "&emsp14;": "\u2005",
  "&emsp;": "\u2003",
  "&eng;": "\u014B",
  "&ensp;": "\u2002",
  "&eogon;": "\u0119",
  "&eopf;": "\u{1D556}",
  "&epar;": "\u22D5",
  "&eparsl;": "\u29E3",
  "&eplus;": "\u2A71",
  "&epsi;": "\u03B5",
  "&epsilon;": "\u03B5",
  "&epsiv;": "\u03F5",
  "&eqcirc;": "\u2256",
  "&eqcolon;": "\u2255",
  "&eqsim;": "\u2242",
  "&eqslantgtr;": "\u2A96",
  "&eqslantless;": "\u2A95",
  "&equals;": "=",
  "&equest;": "\u225F",
  "&equiv;": "\u2261",
  "&equivDD;": "\u2A78",
  "&eqvparsl;": "\u29E5",
  "&erDot;": "\u2253",
  "&erarr;": "\u2971",
  "&escr;": "\u212F",
  "&esdot;": "\u2250",
  "&esim;": "\u2242",
  "&eta;": "\u03B7",
  "&eth": "\xF0",
  "&eth;": "\xF0",
  "&euml": "\xEB",
  "&euml;": "\xEB",
  "&euro;": "\u20AC",
  "&excl;": "!",
  "&exist;": "\u2203",
  "&expectation;": "\u2130",
  "&exponentiale;": "\u2147",
  "&fallingdotseq;": "\u2252",
  "&fcy;": "\u0444",
  "&female;": "\u2640",
  "&ffilig;": "\uFB03",
  "&fflig;": "\uFB00",
  "&ffllig;": "\uFB04",
  "&ffr;": "\u{1D523}",
  "&filig;": "\uFB01",
  "&fjlig;": "fj",
  "&flat;": "\u266D",
  "&fllig;": "\uFB02",
  "&fltns;": "\u25B1",
  "&fnof;": "\u0192",
  "&fopf;": "\u{1D557}",
  "&forall;": "\u2200",
  "&fork;": "\u22D4",
  "&forkv;": "\u2AD9",
  "&fpartint;": "\u2A0D",
  "&frac12": "\xBD",
  "&frac12;": "\xBD",
  "&frac13;": "\u2153",
  "&frac14": "\xBC",
  "&frac14;": "\xBC",
  "&frac15;": "\u2155",
  "&frac16;": "\u2159",
  "&frac18;": "\u215B",
  "&frac23;": "\u2154",
  "&frac25;": "\u2156",
  "&frac34": "\xBE",
  "&frac34;": "\xBE",
  "&frac35;": "\u2157",
  "&frac38;": "\u215C",
  "&frac45;": "\u2158",
  "&frac56;": "\u215A",
  "&frac58;": "\u215D",
  "&frac78;": "\u215E",
  "&frasl;": "\u2044",
  "&frown;": "\u2322",
  "&fscr;": "\u{1D4BB}",
  "&gE;": "\u2267",
  "&gEl;": "\u2A8C",
  "&gacute;": "\u01F5",
  "&gamma;": "\u03B3",
  "&gammad;": "\u03DD",
  "&gap;": "\u2A86",
  "&gbreve;": "\u011F",
  "&gcirc;": "\u011D",
  "&gcy;": "\u0433",
  "&gdot;": "\u0121",
  "&ge;": "\u2265",
  "&gel;": "\u22DB",
  "&geq;": "\u2265",
  "&geqq;": "\u2267",
  "&geqslant;": "\u2A7E",
  "&ges;": "\u2A7E",
  "&gescc;": "\u2AA9",
  "&gesdot;": "\u2A80",
  "&gesdoto;": "\u2A82",
  "&gesdotol;": "\u2A84",
  "&gesl;": "\u22DB\uFE00",
  "&gesles;": "\u2A94",
  "&gfr;": "\u{1D524}",
  "&gg;": "\u226B",
  "&ggg;": "\u22D9",
  "&gimel;": "\u2137",
  "&gjcy;": "\u0453",
  "&gl;": "\u2277",
  "&glE;": "\u2A92",
  "&gla;": "\u2AA5",
  "&glj;": "\u2AA4",
  "&gnE;": "\u2269",
  "&gnap;": "\u2A8A",
  "&gnapprox;": "\u2A8A",
  "&gne;": "\u2A88",
  "&gneq;": "\u2A88",
  "&gneqq;": "\u2269",
  "&gnsim;": "\u22E7",
  "&gopf;": "\u{1D558}",
  "&grave;": "`",
  "&gscr;": "\u210A",
  "&gsim;": "\u2273",
  "&gsime;": "\u2A8E",
  "&gsiml;": "\u2A90",
  "&gt": ">",
  "&gt;": ">",
  "&gtcc;": "\u2AA7",
  "&gtcir;": "\u2A7A",
  "&gtdot;": "\u22D7",
  "&gtlPar;": "\u2995",
  "&gtquest;": "\u2A7C",
  "&gtrapprox;": "\u2A86",
  "&gtrarr;": "\u2978",
  "&gtrdot;": "\u22D7",
  "&gtreqless;": "\u22DB",
  "&gtreqqless;": "\u2A8C",
  "&gtrless;": "\u2277",
  "&gtrsim;": "\u2273",
  "&gvertneqq;": "\u2269\uFE00",
  "&gvnE;": "\u2269\uFE00",
  "&hArr;": "\u21D4",
  "&hairsp;": "\u200A",
  "&half;": "\xBD",
  "&hamilt;": "\u210B",
  "&hardcy;": "\u044A",
  "&harr;": "\u2194",
  "&harrcir;": "\u2948",
  "&harrw;": "\u21AD",
  "&hbar;": "\u210F",
  "&hcirc;": "\u0125",
  "&hearts;": "\u2665",
  "&heartsuit;": "\u2665",
  "&hellip;": "\u2026",
  "&hercon;": "\u22B9",
  "&hfr;": "\u{1D525}",
  "&hksearow;": "\u2925",
  "&hkswarow;": "\u2926",
  "&hoarr;": "\u21FF",
  "&homtht;": "\u223B",
  "&hookleftarrow;": "\u21A9",
  "&hookrightarrow;": "\u21AA",
  "&hopf;": "\u{1D559}",
  "&horbar;": "\u2015",
  "&hscr;": "\u{1D4BD}",
  "&hslash;": "\u210F",
  "&hstrok;": "\u0127",
  "&hybull;": "\u2043",
  "&hyphen;": "\u2010",
  "&iacute": "\xED",
  "&iacute;": "\xED",
  "&ic;": "\u2063",
  "&icirc": "\xEE",
  "&icirc;": "\xEE",
  "&icy;": "\u0438",
  "&iecy;": "\u0435",
  "&iexcl": "\xA1",
  "&iexcl;": "\xA1",
  "&iff;": "\u21D4",
  "&ifr;": "\u{1D526}",
  "&igrave": "\xEC",
  "&igrave;": "\xEC",
  "&ii;": "\u2148",
  "&iiiint;": "\u2A0C",
  "&iiint;": "\u222D",
  "&iinfin;": "\u29DC",
  "&iiota;": "\u2129",
  "&ijlig;": "\u0133",
  "&imacr;": "\u012B",
  "&image;": "\u2111",
  "&imagline;": "\u2110",
  "&imagpart;": "\u2111",
  "&imath;": "\u0131",
  "&imof;": "\u22B7",
  "&imped;": "\u01B5",
  "&in;": "\u2208",
  "&incare;": "\u2105",
  "&infin;": "\u221E",
  "&infintie;": "\u29DD",
  "&inodot;": "\u0131",
  "&int;": "\u222B",
  "&intcal;": "\u22BA",
  "&integers;": "\u2124",
  "&intercal;": "\u22BA",
  "&intlarhk;": "\u2A17",
  "&intprod;": "\u2A3C",
  "&iocy;": "\u0451",
  "&iogon;": "\u012F",
  "&iopf;": "\u{1D55A}",
  "&iota;": "\u03B9",
  "&iprod;": "\u2A3C",
  "&iquest": "\xBF",
  "&iquest;": "\xBF",
  "&iscr;": "\u{1D4BE}",
  "&isin;": "\u2208",
  "&isinE;": "\u22F9",
  "&isindot;": "\u22F5",
  "&isins;": "\u22F4",
  "&isinsv;": "\u22F3",
  "&isinv;": "\u2208",
  "&it;": "\u2062",
  "&itilde;": "\u0129",
  "&iukcy;": "\u0456",
  "&iuml": "\xEF",
  "&iuml;": "\xEF",
  "&jcirc;": "\u0135",
  "&jcy;": "\u0439",
  "&jfr;": "\u{1D527}",
  "&jmath;": "\u0237",
  "&jopf;": "\u{1D55B}",
  "&jscr;": "\u{1D4BF}",
  "&jsercy;": "\u0458",
  "&jukcy;": "\u0454",
  "&kappa;": "\u03BA",
  "&kappav;": "\u03F0",
  "&kcedil;": "\u0137",
  "&kcy;": "\u043A",
  "&kfr;": "\u{1D528}",
  "&kgreen;": "\u0138",
  "&khcy;": "\u0445",
  "&kjcy;": "\u045C",
  "&kopf;": "\u{1D55C}",
  "&kscr;": "\u{1D4C0}",
  "&lAarr;": "\u21DA",
  "&lArr;": "\u21D0",
  "&lAtail;": "\u291B",
  "&lBarr;": "\u290E",
  "&lE;": "\u2266",
  "&lEg;": "\u2A8B",
  "&lHar;": "\u2962",
  "&lacute;": "\u013A",
  "&laemptyv;": "\u29B4",
  "&lagran;": "\u2112",
  "&lambda;": "\u03BB",
  "&lang;": "\u27E8",
  "&langd;": "\u2991",
  "&langle;": "\u27E8",
  "&lap;": "\u2A85",
  "&laquo": "\xAB",
  "&laquo;": "\xAB",
  "&larr;": "\u2190",
  "&larrb;": "\u21E4",
  "&larrbfs;": "\u291F",
  "&larrfs;": "\u291D",
  "&larrhk;": "\u21A9",
  "&larrlp;": "\u21AB",
  "&larrpl;": "\u2939",
  "&larrsim;": "\u2973",
  "&larrtl;": "\u21A2",
  "&lat;": "\u2AAB",
  "&latail;": "\u2919",
  "&late;": "\u2AAD",
  "&lates;": "\u2AAD\uFE00",
  "&lbarr;": "\u290C",
  "&lbbrk;": "\u2772",
  "&lbrace;": "{",
  "&lbrack;": "[",
  "&lbrke;": "\u298B",
  "&lbrksld;": "\u298F",
  "&lbrkslu;": "\u298D",
  "&lcaron;": "\u013E",
  "&lcedil;": "\u013C",
  "&lceil;": "\u2308",
  "&lcub;": "{",
  "&lcy;": "\u043B",
  "&ldca;": "\u2936",
  "&ldquo;": "\u201C",
  "&ldquor;": "\u201E",
  "&ldrdhar;": "\u2967",
  "&ldrushar;": "\u294B",
  "&ldsh;": "\u21B2",
  "&le;": "\u2264",
  "&leftarrow;": "\u2190",
  "&leftarrowtail;": "\u21A2",
  "&leftharpoondown;": "\u21BD",
  "&leftharpoonup;": "\u21BC",
  "&leftleftarrows;": "\u21C7",
  "&leftrightarrow;": "\u2194",
  "&leftrightarrows;": "\u21C6",
  "&leftrightharpoons;": "\u21CB",
  "&leftrightsquigarrow;": "\u21AD",
  "&leftthreetimes;": "\u22CB",
  "&leg;": "\u22DA",
  "&leq;": "\u2264",
  "&leqq;": "\u2266",
  "&leqslant;": "\u2A7D",
  "&les;": "\u2A7D",
  "&lescc;": "\u2AA8",
  "&lesdot;": "\u2A7F",
  "&lesdoto;": "\u2A81",
  "&lesdotor;": "\u2A83",
  "&lesg;": "\u22DA\uFE00",
  "&lesges;": "\u2A93",
  "&lessapprox;": "\u2A85",
  "&lessdot;": "\u22D6",
  "&lesseqgtr;": "\u22DA",
  "&lesseqqgtr;": "\u2A8B",
  "&lessgtr;": "\u2276",
  "&lesssim;": "\u2272",
  "&lfisht;": "\u297C",
  "&lfloor;": "\u230A",
  "&lfr;": "\u{1D529}",
  "&lg;": "\u2276",
  "&lgE;": "\u2A91",
  "&lhard;": "\u21BD",
  "&lharu;": "\u21BC",
  "&lharul;": "\u296A",
  "&lhblk;": "\u2584",
  "&ljcy;": "\u0459",
  "&ll;": "\u226A",
  "&llarr;": "\u21C7",
  "&llcorner;": "\u231E",
  "&llhard;": "\u296B",
  "&lltri;": "\u25FA",
  "&lmidot;": "\u0140",
  "&lmoust;": "\u23B0",
  "&lmoustache;": "\u23B0",
  "&lnE;": "\u2268",
  "&lnap;": "\u2A89",
  "&lnapprox;": "\u2A89",
  "&lne;": "\u2A87",
  "&lneq;": "\u2A87",
  "&lneqq;": "\u2268",
  "&lnsim;": "\u22E6",
  "&loang;": "\u27EC",
  "&loarr;": "\u21FD",
  "&lobrk;": "\u27E6",
  "&longleftarrow;": "\u27F5",
  "&longleftrightarrow;": "\u27F7",
  "&longmapsto;": "\u27FC",
  "&longrightarrow;": "\u27F6",
  "&looparrowleft;": "\u21AB",
  "&looparrowright;": "\u21AC",
  "&lopar;": "\u2985",
  "&lopf;": "\u{1D55D}",
  "&loplus;": "\u2A2D",
  "&lotimes;": "\u2A34",
  "&lowast;": "\u2217",
  "&lowbar;": "_",
  "&loz;": "\u25CA",
  "&lozenge;": "\u25CA",
  "&lozf;": "\u29EB",
  "&lpar;": "(",
  "&lparlt;": "\u2993",
  "&lrarr;": "\u21C6",
  "&lrcorner;": "\u231F",
  "&lrhar;": "\u21CB",
  "&lrhard;": "\u296D",
  "&lrm;": "\u200E",
  "&lrtri;": "\u22BF",
  "&lsaquo;": "\u2039",
  "&lscr;": "\u{1D4C1}",
  "&lsh;": "\u21B0",
  "&lsim;": "\u2272",
  "&lsime;": "\u2A8D",
  "&lsimg;": "\u2A8F",
  "&lsqb;": "[",
  "&lsquo;": "\u2018",
  "&lsquor;": "\u201A",
  "&lstrok;": "\u0142",
  "&lt": "<",
  "&lt;": "<",
  "&ltcc;": "\u2AA6",
  "&ltcir;": "\u2A79",
  "&ltdot;": "\u22D6",
  "&lthree;": "\u22CB",
  "&ltimes;": "\u22C9",
  "&ltlarr;": "\u2976",
  "&ltquest;": "\u2A7B",
  "&ltrPar;": "\u2996",
  "&ltri;": "\u25C3",
  "&ltrie;": "\u22B4",
  "&ltrif;": "\u25C2",
  "&lurdshar;": "\u294A",
  "&luruhar;": "\u2966",
  "&lvertneqq;": "\u2268\uFE00",
  "&lvnE;": "\u2268\uFE00",
  "&mDDot;": "\u223A",
  "&macr": "\xAF",
  "&macr;": "\xAF",
  "&male;": "\u2642",
  "&malt;": "\u2720",
  "&maltese;": "\u2720",
  "&map;": "\u21A6",
  "&mapsto;": "\u21A6",
  "&mapstodown;": "\u21A7",
  "&mapstoleft;": "\u21A4",
  "&mapstoup;": "\u21A5",
  "&marker;": "\u25AE",
  "&mcomma;": "\u2A29",
  "&mcy;": "\u043C",
  "&mdash;": "\u2014",
  "&measuredangle;": "\u2221",
  "&mfr;": "\u{1D52A}",
  "&mho;": "\u2127",
  "&micro": "\xB5",
  "&micro;": "\xB5",
  "&mid;": "\u2223",
  "&midast;": "*",
  "&midcir;": "\u2AF0",
  "&middot": "\xB7",
  "&middot;": "\xB7",
  "&minus;": "\u2212",
  "&minusb;": "\u229F",
  "&minusd;": "\u2238",
  "&minusdu;": "\u2A2A",
  "&mlcp;": "\u2ADB",
  "&mldr;": "\u2026",
  "&mnplus;": "\u2213",
  "&models;": "\u22A7",
  "&mopf;": "\u{1D55E}",
  "&mp;": "\u2213",
  "&mscr;": "\u{1D4C2}",
  "&mstpos;": "\u223E",
  "&mu;": "\u03BC",
  "&multimap;": "\u22B8",
  "&mumap;": "\u22B8",
  "&nGg;": "\u22D9\u0338",
  "&nGt;": "\u226B\u20D2",
  "&nGtv;": "\u226B\u0338",
  "&nLeftarrow;": "\u21CD",
  "&nLeftrightarrow;": "\u21CE",
  "&nLl;": "\u22D8\u0338",
  "&nLt;": "\u226A\u20D2",
  "&nLtv;": "\u226A\u0338",
  "&nRightarrow;": "\u21CF",
  "&nVDash;": "\u22AF",
  "&nVdash;": "\u22AE",
  "&nabla;": "\u2207",
  "&nacute;": "\u0144",
  "&nang;": "\u2220\u20D2",
  "&nap;": "\u2249",
  "&napE;": "\u2A70\u0338",
  "&napid;": "\u224B\u0338",
  "&napos;": "\u0149",
  "&napprox;": "\u2249",
  "&natur;": "\u266E",
  "&natural;": "\u266E",
  "&naturals;": "\u2115",
  "&nbsp": "\xA0",
  "&nbsp;": "\xA0",
  "&nbump;": "\u224E\u0338",
  "&nbumpe;": "\u224F\u0338",
  "&ncap;": "\u2A43",
  "&ncaron;": "\u0148",
  "&ncedil;": "\u0146",
  "&ncong;": "\u2247",
  "&ncongdot;": "\u2A6D\u0338",
  "&ncup;": "\u2A42",
  "&ncy;": "\u043D",
  "&ndash;": "\u2013",
  "&ne;": "\u2260",
  "&neArr;": "\u21D7",
  "&nearhk;": "\u2924",
  "&nearr;": "\u2197",
  "&nearrow;": "\u2197",
  "&nedot;": "\u2250\u0338",
  "&nequiv;": "\u2262",
  "&nesear;": "\u2928",
  "&nesim;": "\u2242\u0338",
  "&nexist;": "\u2204",
  "&nexists;": "\u2204",
  "&nfr;": "\u{1D52B}",
  "&ngE;": "\u2267\u0338",
  "&nge;": "\u2271",
  "&ngeq;": "\u2271",
  "&ngeqq;": "\u2267\u0338",
  "&ngeqslant;": "\u2A7E\u0338",
  "&nges;": "\u2A7E\u0338",
  "&ngsim;": "\u2275",
  "&ngt;": "\u226F",
  "&ngtr;": "\u226F",
  "&nhArr;": "\u21CE",
  "&nharr;": "\u21AE",
  "&nhpar;": "\u2AF2",
  "&ni;": "\u220B",
  "&nis;": "\u22FC",
  "&nisd;": "\u22FA",
  "&niv;": "\u220B",
  "&njcy;": "\u045A",
  "&nlArr;": "\u21CD",
  "&nlE;": "\u2266\u0338",
  "&nlarr;": "\u219A",
  "&nldr;": "\u2025",
  "&nle;": "\u2270",
  "&nleftarrow;": "\u219A",
  "&nleftrightarrow;": "\u21AE",
  "&nleq;": "\u2270",
  "&nleqq;": "\u2266\u0338",
  "&nleqslant;": "\u2A7D\u0338",
  "&nles;": "\u2A7D\u0338",
  "&nless;": "\u226E",
  "&nlsim;": "\u2274",
  "&nlt;": "\u226E",
  "&nltri;": "\u22EA",
  "&nltrie;": "\u22EC",
  "&nmid;": "\u2224",
  "&nopf;": "\u{1D55F}",
  "&not": "\xAC",
  "&not;": "\xAC",
  "&notin;": "\u2209",
  "&notinE;": "\u22F9\u0338",
  "&notindot;": "\u22F5\u0338",
  "&notinva;": "\u2209",
  "&notinvb;": "\u22F7",
  "&notinvc;": "\u22F6",
  "&notni;": "\u220C",
  "&notniva;": "\u220C",
  "&notnivb;": "\u22FE",
  "&notnivc;": "\u22FD",
  "&npar;": "\u2226",
  "&nparallel;": "\u2226",
  "&nparsl;": "\u2AFD\u20E5",
  "&npart;": "\u2202\u0338",
  "&npolint;": "\u2A14",
  "&npr;": "\u2280",
  "&nprcue;": "\u22E0",
  "&npre;": "\u2AAF\u0338",
  "&nprec;": "\u2280",
  "&npreceq;": "\u2AAF\u0338",
  "&nrArr;": "\u21CF",
  "&nrarr;": "\u219B",
  "&nrarrc;": "\u2933\u0338",
  "&nrarrw;": "\u219D\u0338",
  "&nrightarrow;": "\u219B",
  "&nrtri;": "\u22EB",
  "&nrtrie;": "\u22ED",
  "&nsc;": "\u2281",
  "&nsccue;": "\u22E1",
  "&nsce;": "\u2AB0\u0338",
  "&nscr;": "\u{1D4C3}",
  "&nshortmid;": "\u2224",
  "&nshortparallel;": "\u2226",
  "&nsim;": "\u2241",
  "&nsime;": "\u2244",
  "&nsimeq;": "\u2244",
  "&nsmid;": "\u2224",
  "&nspar;": "\u2226",
  "&nsqsube;": "\u22E2",
  "&nsqsupe;": "\u22E3",
  "&nsub;": "\u2284",
  "&nsubE;": "\u2AC5\u0338",
  "&nsube;": "\u2288",
  "&nsubset;": "\u2282\u20D2",
  "&nsubseteq;": "\u2288",
  "&nsubseteqq;": "\u2AC5\u0338",
  "&nsucc;": "\u2281",
  "&nsucceq;": "\u2AB0\u0338",
  "&nsup;": "\u2285",
  "&nsupE;": "\u2AC6\u0338",
  "&nsupe;": "\u2289",
  "&nsupset;": "\u2283\u20D2",
  "&nsupseteq;": "\u2289",
  "&nsupseteqq;": "\u2AC6\u0338",
  "&ntgl;": "\u2279",
  "&ntilde": "\xF1",
  "&ntilde;": "\xF1",
  "&ntlg;": "\u2278",
  "&ntriangleleft;": "\u22EA",
  "&ntrianglelefteq;": "\u22EC",
  "&ntriangleright;": "\u22EB",
  "&ntrianglerighteq;": "\u22ED",
  "&nu;": "\u03BD",
  "&num;": "#",
  "&numero;": "\u2116",
  "&numsp;": "\u2007",
  "&nvDash;": "\u22AD",
  "&nvHarr;": "\u2904",
  "&nvap;": "\u224D\u20D2",
  "&nvdash;": "\u22AC",
  "&nvge;": "\u2265\u20D2",
  "&nvgt;": ">\u20D2",
  "&nvinfin;": "\u29DE",
  "&nvlArr;": "\u2902",
  "&nvle;": "\u2264\u20D2",
  "&nvlt;": "<\u20D2",
  "&nvltrie;": "\u22B4\u20D2",
  "&nvrArr;": "\u2903",
  "&nvrtrie;": "\u22B5\u20D2",
  "&nvsim;": "\u223C\u20D2",
  "&nwArr;": "\u21D6",
  "&nwarhk;": "\u2923",
  "&nwarr;": "\u2196",
  "&nwarrow;": "\u2196",
  "&nwnear;": "\u2927",
  "&oS;": "\u24C8",
  "&oacute": "\xF3",
  "&oacute;": "\xF3",
  "&oast;": "\u229B",
  "&ocir;": "\u229A",
  "&ocirc": "\xF4",
  "&ocirc;": "\xF4",
  "&ocy;": "\u043E",
  "&odash;": "\u229D",
  "&odblac;": "\u0151",
  "&odiv;": "\u2A38",
  "&odot;": "\u2299",
  "&odsold;": "\u29BC",
  "&oelig;": "\u0153",
  "&ofcir;": "\u29BF",
  "&ofr;": "\u{1D52C}",
  "&ogon;": "\u02DB",
  "&ograve": "\xF2",
  "&ograve;": "\xF2",
  "&ogt;": "\u29C1",
  "&ohbar;": "\u29B5",
  "&ohm;": "\u03A9",
  "&oint;": "\u222E",
  "&olarr;": "\u21BA",
  "&olcir;": "\u29BE",
  "&olcross;": "\u29BB",
  "&oline;": "\u203E",
  "&olt;": "\u29C0",
  "&omacr;": "\u014D",
  "&omega;": "\u03C9",
  "&omicron;": "\u03BF",
  "&omid;": "\u29B6",
  "&ominus;": "\u2296",
  "&oopf;": "\u{1D560}",
  "&opar;": "\u29B7",
  "&operp;": "\u29B9",
  "&oplus;": "\u2295",
  "&or;": "\u2228",
  "&orarr;": "\u21BB",
  "&ord;": "\u2A5D",
  "&order;": "\u2134",
  "&orderof;": "\u2134",
  "&ordf": "\xAA",
  "&ordf;": "\xAA",
  "&ordm": "\xBA",
  "&ordm;": "\xBA",
  "&origof;": "\u22B6",
  "&oror;": "\u2A56",
  "&orslope;": "\u2A57",
  "&orv;": "\u2A5B",
  "&oscr;": "\u2134",
  "&oslash": "\xF8",
  "&oslash;": "\xF8",
  "&osol;": "\u2298",
  "&otilde": "\xF5",
  "&otilde;": "\xF5",
  "&otimes;": "\u2297",
  "&otimesas;": "\u2A36",
  "&ouml": "\xF6",
  "&ouml;": "\xF6",
  "&ovbar;": "\u233D",
  "&par;": "\u2225",
  "&para": "\xB6",
  "&para;": "\xB6",
  "&parallel;": "\u2225",
  "&parsim;": "\u2AF3",
  "&parsl;": "\u2AFD",
  "&part;": "\u2202",
  "&pcy;": "\u043F",
  "&percnt;": "%",
  "&period;": ".",
  "&permil;": "\u2030",
  "&perp;": "\u22A5",
  "&pertenk;": "\u2031",
  "&pfr;": "\u{1D52D}",
  "&phi;": "\u03C6",
  "&phiv;": "\u03D5",
  "&phmmat;": "\u2133",
  "&phone;": "\u260E",
  "&pi;": "\u03C0",
  "&pitchfork;": "\u22D4",
  "&piv;": "\u03D6",
  "&planck;": "\u210F",
  "&planckh;": "\u210E",
  "&plankv;": "\u210F",
  "&plus;": "+",
  "&plusacir;": "\u2A23",
  "&plusb;": "\u229E",
  "&pluscir;": "\u2A22",
  "&plusdo;": "\u2214",
  "&plusdu;": "\u2A25",
  "&pluse;": "\u2A72",
  "&plusmn": "\xB1",
  "&plusmn;": "\xB1",
  "&plussim;": "\u2A26",
  "&plustwo;": "\u2A27",
  "&pm;": "\xB1",
  "&pointint;": "\u2A15",
  "&popf;": "\u{1D561}",
  "&pound": "\xA3",
  "&pound;": "\xA3",
  "&pr;": "\u227A",
  "&prE;": "\u2AB3",
  "&prap;": "\u2AB7",
  "&prcue;": "\u227C",
  "&pre;": "\u2AAF",
  "&prec;": "\u227A",
  "&precapprox;": "\u2AB7",
  "&preccurlyeq;": "\u227C",
  "&preceq;": "\u2AAF",
  "&precnapprox;": "\u2AB9",
  "&precneqq;": "\u2AB5",
  "&precnsim;": "\u22E8",
  "&precsim;": "\u227E",
  "&prime;": "\u2032",
  "&primes;": "\u2119",
  "&prnE;": "\u2AB5",
  "&prnap;": "\u2AB9",
  "&prnsim;": "\u22E8",
  "&prod;": "\u220F",
  "&profalar;": "\u232E",
  "&profline;": "\u2312",
  "&profsurf;": "\u2313",
  "&prop;": "\u221D",
  "&propto;": "\u221D",
  "&prsim;": "\u227E",
  "&prurel;": "\u22B0",
  "&pscr;": "\u{1D4C5}",
  "&psi;": "\u03C8",
  "&puncsp;": "\u2008",
  "&qfr;": "\u{1D52E}",
  "&qint;": "\u2A0C",
  "&qopf;": "\u{1D562}",
  "&qprime;": "\u2057",
  "&qscr;": "\u{1D4C6}",
  "&quaternions;": "\u210D",
  "&quatint;": "\u2A16",
  "&quest;": "?",
  "&questeq;": "\u225F",
  "&quot": '"',
  "&quot;": '"',
  "&rAarr;": "\u21DB",
  "&rArr;": "\u21D2",
  "&rAtail;": "\u291C",
  "&rBarr;": "\u290F",
  "&rHar;": "\u2964",
  "&race;": "\u223D\u0331",
  "&racute;": "\u0155",
  "&radic;": "\u221A",
  "&raemptyv;": "\u29B3",
  "&rang;": "\u27E9",
  "&rangd;": "\u2992",
  "&range;": "\u29A5",
  "&rangle;": "\u27E9",
  "&raquo": "\xBB",
  "&raquo;": "\xBB",
  "&rarr;": "\u2192",
  "&rarrap;": "\u2975",
  "&rarrb;": "\u21E5",
  "&rarrbfs;": "\u2920",
  "&rarrc;": "\u2933",
  "&rarrfs;": "\u291E",
  "&rarrhk;": "\u21AA",
  "&rarrlp;": "\u21AC",
  "&rarrpl;": "\u2945",
  "&rarrsim;": "\u2974",
  "&rarrtl;": "\u21A3",
  "&rarrw;": "\u219D",
  "&ratail;": "\u291A",
  "&ratio;": "\u2236",
  "&rationals;": "\u211A",
  "&rbarr;": "\u290D",
  "&rbbrk;": "\u2773",
  "&rbrace;": "}",
  "&rbrack;": "]",
  "&rbrke;": "\u298C",
  "&rbrksld;": "\u298E",
  "&rbrkslu;": "\u2990",
  "&rcaron;": "\u0159",
  "&rcedil;": "\u0157",
  "&rceil;": "\u2309",
  "&rcub;": "}",
  "&rcy;": "\u0440",
  "&rdca;": "\u2937",
  "&rdldhar;": "\u2969",
  "&rdquo;": "\u201D",
  "&rdquor;": "\u201D",
  "&rdsh;": "\u21B3",
  "&real;": "\u211C",
  "&realine;": "\u211B",
  "&realpart;": "\u211C",
  "&reals;": "\u211D",
  "&rect;": "\u25AD",
  "&reg": "\xAE",
  "&reg;": "\xAE",
  "&rfisht;": "\u297D",
  "&rfloor;": "\u230B",
  "&rfr;": "\u{1D52F}",
  "&rhard;": "\u21C1",
  "&rharu;": "\u21C0",
  "&rharul;": "\u296C",
  "&rho;": "\u03C1",
  "&rhov;": "\u03F1",
  "&rightarrow;": "\u2192",
  "&rightarrowtail;": "\u21A3",
  "&rightharpoondown;": "\u21C1",
  "&rightharpoonup;": "\u21C0",
  "&rightleftarrows;": "\u21C4",
  "&rightleftharpoons;": "\u21CC",
  "&rightrightarrows;": "\u21C9",
  "&rightsquigarrow;": "\u219D",
  "&rightthreetimes;": "\u22CC",
  "&ring;": "\u02DA",
  "&risingdotseq;": "\u2253",
  "&rlarr;": "\u21C4",
  "&rlhar;": "\u21CC",
  "&rlm;": "\u200F",
  "&rmoust;": "\u23B1",
  "&rmoustache;": "\u23B1",
  "&rnmid;": "\u2AEE",
  "&roang;": "\u27ED",
  "&roarr;": "\u21FE",
  "&robrk;": "\u27E7",
  "&ropar;": "\u2986",
  "&ropf;": "\u{1D563}",
  "&roplus;": "\u2A2E",
  "&rotimes;": "\u2A35",
  "&rpar;": ")",
  "&rpargt;": "\u2994",
  "&rppolint;": "\u2A12",
  "&rrarr;": "\u21C9",
  "&rsaquo;": "\u203A",
  "&rscr;": "\u{1D4C7}",
  "&rsh;": "\u21B1",
  "&rsqb;": "]",
  "&rsquo;": "\u2019",
  "&rsquor;": "\u2019",
  "&rthree;": "\u22CC",
  "&rtimes;": "\u22CA",
  "&rtri;": "\u25B9",
  "&rtrie;": "\u22B5",
  "&rtrif;": "\u25B8",
  "&rtriltri;": "\u29CE",
  "&ruluhar;": "\u2968",
  "&rx;": "\u211E",
  "&sacute;": "\u015B",
  "&sbquo;": "\u201A",
  "&sc;": "\u227B",
  "&scE;": "\u2AB4",
  "&scap;": "\u2AB8",
  "&scaron;": "\u0161",
  "&sccue;": "\u227D",
  "&sce;": "\u2AB0",
  "&scedil;": "\u015F",
  "&scirc;": "\u015D",
  "&scnE;": "\u2AB6",
  "&scnap;": "\u2ABA",
  "&scnsim;": "\u22E9",
  "&scpolint;": "\u2A13",
  "&scsim;": "\u227F",
  "&scy;": "\u0441",
  "&sdot;": "\u22C5",
  "&sdotb;": "\u22A1",
  "&sdote;": "\u2A66",
  "&seArr;": "\u21D8",
  "&searhk;": "\u2925",
  "&searr;": "\u2198",
  "&searrow;": "\u2198",
  "&sect": "\xA7",
  "&sect;": "\xA7",
  "&semi;": ";",
  "&seswar;": "\u2929",
  "&setminus;": "\u2216",
  "&setmn;": "\u2216",
  "&sext;": "\u2736",
  "&sfr;": "\u{1D530}",
  "&sfrown;": "\u2322",
  "&sharp;": "\u266F",
  "&shchcy;": "\u0449",
  "&shcy;": "\u0448",
  "&shortmid;": "\u2223",
  "&shortparallel;": "\u2225",
  "&shy": "\xAD",
  "&shy;": "\xAD",
  "&sigma;": "\u03C3",
  "&sigmaf;": "\u03C2",
  "&sigmav;": "\u03C2",
  "&sim;": "\u223C",
  "&simdot;": "\u2A6A",
  "&sime;": "\u2243",
  "&simeq;": "\u2243",
  "&simg;": "\u2A9E",
  "&simgE;": "\u2AA0",
  "&siml;": "\u2A9D",
  "&simlE;": "\u2A9F",
  "&simne;": "\u2246",
  "&simplus;": "\u2A24",
  "&simrarr;": "\u2972",
  "&slarr;": "\u2190",
  "&smallsetminus;": "\u2216",
  "&smashp;": "\u2A33",
  "&smeparsl;": "\u29E4",
  "&smid;": "\u2223",
  "&smile;": "\u2323",
  "&smt;": "\u2AAA",
  "&smte;": "\u2AAC",
  "&smtes;": "\u2AAC\uFE00",
  "&softcy;": "\u044C",
  "&sol;": "/",
  "&solb;": "\u29C4",
  "&solbar;": "\u233F",
  "&sopf;": "\u{1D564}",
  "&spades;": "\u2660",
  "&spadesuit;": "\u2660",
  "&spar;": "\u2225",
  "&sqcap;": "\u2293",
  "&sqcaps;": "\u2293\uFE00",
  "&sqcup;": "\u2294",
  "&sqcups;": "\u2294\uFE00",
  "&sqsub;": "\u228F",
  "&sqsube;": "\u2291",
  "&sqsubset;": "\u228F",
  "&sqsubseteq;": "\u2291",
  "&sqsup;": "\u2290",
  "&sqsupe;": "\u2292",
  "&sqsupset;": "\u2290",
  "&sqsupseteq;": "\u2292",
  "&squ;": "\u25A1",
  "&square;": "\u25A1",
  "&squarf;": "\u25AA",
  "&squf;": "\u25AA",
  "&srarr;": "\u2192",
  "&sscr;": "\u{1D4C8}",
  "&ssetmn;": "\u2216",
  "&ssmile;": "\u2323",
  "&sstarf;": "\u22C6",
  "&star;": "\u2606",
  "&starf;": "\u2605",
  "&straightepsilon;": "\u03F5",
  "&straightphi;": "\u03D5",
  "&strns;": "\xAF",
  "&sub;": "\u2282",
  "&subE;": "\u2AC5",
  "&subdot;": "\u2ABD",
  "&sube;": "\u2286",
  "&subedot;": "\u2AC3",
  "&submult;": "\u2AC1",
  "&subnE;": "\u2ACB",
  "&subne;": "\u228A",
  "&subplus;": "\u2ABF",
  "&subrarr;": "\u2979",
  "&subset;": "\u2282",
  "&subseteq;": "\u2286",
  "&subseteqq;": "\u2AC5",
  "&subsetneq;": "\u228A",
  "&subsetneqq;": "\u2ACB",
  "&subsim;": "\u2AC7",
  "&subsub;": "\u2AD5",
  "&subsup;": "\u2AD3",
  "&succ;": "\u227B",
  "&succapprox;": "\u2AB8",
  "&succcurlyeq;": "\u227D",
  "&succeq;": "\u2AB0",
  "&succnapprox;": "\u2ABA",
  "&succneqq;": "\u2AB6",
  "&succnsim;": "\u22E9",
  "&succsim;": "\u227F",
  "&sum;": "\u2211",
  "&sung;": "\u266A",
  "&sup1": "\xB9",
  "&sup1;": "\xB9",
  "&sup2": "\xB2",
  "&sup2;": "\xB2",
  "&sup3": "\xB3",
  "&sup3;": "\xB3",
  "&sup;": "\u2283",
  "&supE;": "\u2AC6",
  "&supdot;": "\u2ABE",
  "&supdsub;": "\u2AD8",
  "&supe;": "\u2287",
  "&supedot;": "\u2AC4",
  "&suphsol;": "\u27C9",
  "&suphsub;": "\u2AD7",
  "&suplarr;": "\u297B",
  "&supmult;": "\u2AC2",
  "&supnE;": "\u2ACC",
  "&supne;": "\u228B",
  "&supplus;": "\u2AC0",
  "&supset;": "\u2283",
  "&supseteq;": "\u2287",
  "&supseteqq;": "\u2AC6",
  "&supsetneq;": "\u228B",
  "&supsetneqq;": "\u2ACC",
  "&supsim;": "\u2AC8",
  "&supsub;": "\u2AD4",
  "&supsup;": "\u2AD6",
  "&swArr;": "\u21D9",
  "&swarhk;": "\u2926",
  "&swarr;": "\u2199",
  "&swarrow;": "\u2199",
  "&swnwar;": "\u292A",
  "&szlig": "\xDF",
  "&szlig;": "\xDF",
  "&target;": "\u2316",
  "&tau;": "\u03C4",
  "&tbrk;": "\u23B4",
  "&tcaron;": "\u0165",
  "&tcedil;": "\u0163",
  "&tcy;": "\u0442",
  "&tdot;": "\u20DB",
  "&telrec;": "\u2315",
  "&tfr;": "\u{1D531}",
  "&there4;": "\u2234",
  "&therefore;": "\u2234",
  "&theta;": "\u03B8",
  "&thetasym;": "\u03D1",
  "&thetav;": "\u03D1",
  "&thickapprox;": "\u2248",
  "&thicksim;": "\u223C",
  "&thinsp;": "\u2009",
  "&thkap;": "\u2248",
  "&thksim;": "\u223C",
  "&thorn": "\xFE",
  "&thorn;": "\xFE",
  "&tilde;": "\u02DC",
  "&times": "\xD7",
  "&times;": "\xD7",
  "&timesb;": "\u22A0",
  "&timesbar;": "\u2A31",
  "&timesd;": "\u2A30",
  "&tint;": "\u222D",
  "&toea;": "\u2928",
  "&top;": "\u22A4",
  "&topbot;": "\u2336",
  "&topcir;": "\u2AF1",
  "&topf;": "\u{1D565}",
  "&topfork;": "\u2ADA",
  "&tosa;": "\u2929",
  "&tprime;": "\u2034",
  "&trade;": "\u2122",
  "&triangle;": "\u25B5",
  "&triangledown;": "\u25BF",
  "&triangleleft;": "\u25C3",
  "&trianglelefteq;": "\u22B4",
  "&triangleq;": "\u225C",
  "&triangleright;": "\u25B9",
  "&trianglerighteq;": "\u22B5",
  "&tridot;": "\u25EC",
  "&trie;": "\u225C",
  "&triminus;": "\u2A3A",
  "&triplus;": "\u2A39",
  "&trisb;": "\u29CD",
  "&tritime;": "\u2A3B",
  "&trpezium;": "\u23E2",
  "&tscr;": "\u{1D4C9}",
  "&tscy;": "\u0446",
  "&tshcy;": "\u045B",
  "&tstrok;": "\u0167",
  "&twixt;": "\u226C",
  "&twoheadleftarrow;": "\u219E",
  "&twoheadrightarrow;": "\u21A0",
  "&uArr;": "\u21D1",
  "&uHar;": "\u2963",
  "&uacute": "\xFA",
  "&uacute;": "\xFA",
  "&uarr;": "\u2191",
  "&ubrcy;": "\u045E",
  "&ubreve;": "\u016D",
  "&ucirc": "\xFB",
  "&ucirc;": "\xFB",
  "&ucy;": "\u0443",
  "&udarr;": "\u21C5",
  "&udblac;": "\u0171",
  "&udhar;": "\u296E",
  "&ufisht;": "\u297E",
  "&ufr;": "\u{1D532}",
  "&ugrave": "\xF9",
  "&ugrave;": "\xF9",
  "&uharl;": "\u21BF",
  "&uharr;": "\u21BE",
  "&uhblk;": "\u2580",
  "&ulcorn;": "\u231C",
  "&ulcorner;": "\u231C",
  "&ulcrop;": "\u230F",
  "&ultri;": "\u25F8",
  "&umacr;": "\u016B",
  "&uml": "\xA8",
  "&uml;": "\xA8",
  "&uogon;": "\u0173",
  "&uopf;": "\u{1D566}",
  "&uparrow;": "\u2191",
  "&updownarrow;": "\u2195",
  "&upharpoonleft;": "\u21BF",
  "&upharpoonright;": "\u21BE",
  "&uplus;": "\u228E",
  "&upsi;": "\u03C5",
  "&upsih;": "\u03D2",
  "&upsilon;": "\u03C5",
  "&upuparrows;": "\u21C8",
  "&urcorn;": "\u231D",
  "&urcorner;": "\u231D",
  "&urcrop;": "\u230E",
  "&uring;": "\u016F",
  "&urtri;": "\u25F9",
  "&uscr;": "\u{1D4CA}",
  "&utdot;": "\u22F0",
  "&utilde;": "\u0169",
  "&utri;": "\u25B5",
  "&utrif;": "\u25B4",
  "&uuarr;": "\u21C8",
  "&uuml": "\xFC",
  "&uuml;": "\xFC",
  "&uwangle;": "\u29A7",
  "&vArr;": "\u21D5",
  "&vBar;": "\u2AE8",
  "&vBarv;": "\u2AE9",
  "&vDash;": "\u22A8",
  "&vangrt;": "\u299C",
  "&varepsilon;": "\u03F5",
  "&varkappa;": "\u03F0",
  "&varnothing;": "\u2205",
  "&varphi;": "\u03D5",
  "&varpi;": "\u03D6",
  "&varpropto;": "\u221D",
  "&varr;": "\u2195",
  "&varrho;": "\u03F1",
  "&varsigma;": "\u03C2",
  "&varsubsetneq;": "\u228A\uFE00",
  "&varsubsetneqq;": "\u2ACB\uFE00",
  "&varsupsetneq;": "\u228B\uFE00",
  "&varsupsetneqq;": "\u2ACC\uFE00",
  "&vartheta;": "\u03D1",
  "&vartriangleleft;": "\u22B2",
  "&vartriangleright;": "\u22B3",
  "&vcy;": "\u0432",
  "&vdash;": "\u22A2",
  "&vee;": "\u2228",
  "&veebar;": "\u22BB",
  "&veeeq;": "\u225A",
  "&vellip;": "\u22EE",
  "&verbar;": "|",
  "&vert;": "|",
  "&vfr;": "\u{1D533}",
  "&vltri;": "\u22B2",
  "&vnsub;": "\u2282\u20D2",
  "&vnsup;": "\u2283\u20D2",
  "&vopf;": "\u{1D567}",
  "&vprop;": "\u221D",
  "&vrtri;": "\u22B3",
  "&vscr;": "\u{1D4CB}",
  "&vsubnE;": "\u2ACB\uFE00",
  "&vsubne;": "\u228A\uFE00",
  "&vsupnE;": "\u2ACC\uFE00",
  "&vsupne;": "\u228B\uFE00",
  "&vzigzag;": "\u299A",
  "&wcirc;": "\u0175",
  "&wedbar;": "\u2A5F",
  "&wedge;": "\u2227",
  "&wedgeq;": "\u2259",
  "&weierp;": "\u2118",
  "&wfr;": "\u{1D534}",
  "&wopf;": "\u{1D568}",
  "&wp;": "\u2118",
  "&wr;": "\u2240",
  "&wreath;": "\u2240",
  "&wscr;": "\u{1D4CC}",
  "&xcap;": "\u22C2",
  "&xcirc;": "\u25EF",
  "&xcup;": "\u22C3",
  "&xdtri;": "\u25BD",
  "&xfr;": "\u{1D535}",
  "&xhArr;": "\u27FA",
  "&xharr;": "\u27F7",
  "&xi;": "\u03BE",
  "&xlArr;": "\u27F8",
  "&xlarr;": "\u27F5",
  "&xmap;": "\u27FC",
  "&xnis;": "\u22FB",
  "&xodot;": "\u2A00",
  "&xopf;": "\u{1D569}",
  "&xoplus;": "\u2A01",
  "&xotime;": "\u2A02",
  "&xrArr;": "\u27F9",
  "&xrarr;": "\u27F6",
  "&xscr;": "\u{1D4CD}",
  "&xsqcup;": "\u2A06",
  "&xuplus;": "\u2A04",
  "&xutri;": "\u25B3",
  "&xvee;": "\u22C1",
  "&xwedge;": "\u22C0",
  "&yacute": "\xFD",
  "&yacute;": "\xFD",
  "&yacy;": "\u044F",
  "&ycirc;": "\u0177",
  "&ycy;": "\u044B",
  "&yen": "\xA5",
  "&yen;": "\xA5",
  "&yfr;": "\u{1D536}",
  "&yicy;": "\u0457",
  "&yopf;": "\u{1D56A}",
  "&yscr;": "\u{1D4CE}",
  "&yucy;": "\u044E",
  "&yuml": "\xFF",
  "&yuml;": "\xFF",
  "&zacute;": "\u017A",
  "&zcaron;": "\u017E",
  "&zcy;": "\u0437",
  "&zdot;": "\u017C",
  "&zeetrf;": "\u2128",
  "&zeta;": "\u03B6",
  "&zfr;": "\u{1D537}",
  "&zhcy;": "\u0436",
  "&zigrarr;": "\u21DD",
  "&zopf;": "\u{1D56B}",
  "&zscr;": "\u{1D4CF}",
  "&zwj;": "\u200D",
  "&zwnj;": "\u200C"
};
var html_entities_default = htmlEntities;

// node_modules/postal-mime/src/text-format.js
function decodeHTMLEntities(str) {
  return str.replace(/&(#\d+|#x[a-f0-9]+|[a-z]+\d*);?/gi, (match, entity) => {
    if (typeof html_entities_default[match] === "string") {
      return html_entities_default[match];
    }
    if (entity.charAt(0) !== "#" || match.charAt(match.length - 1) !== ";") {
      return match;
    }
    let codePoint;
    if (entity.charAt(1) === "x") {
      codePoint = parseInt(entity.substr(2), 16);
    } else {
      codePoint = parseInt(entity.substr(1), 10);
    }
    let output = "";
    if (codePoint >= 55296 && codePoint <= 57343 || codePoint > 1114111) {
      return "\uFFFD";
    }
    if (codePoint > 65535) {
      codePoint -= 65536;
      output += String.fromCharCode(codePoint >>> 10 & 1023 | 55296);
      codePoint = 56320 | codePoint & 1023;
    }
    output += String.fromCharCode(codePoint);
    return output;
  });
}
__name(decodeHTMLEntities, "decodeHTMLEntities");
function escapeHtml(str) {
  return str.trim().replace(/[<>"'?&]/g, (c) => {
    let hex = c.charCodeAt(0).toString(16);
    if (hex.length < 2) {
      hex = "0" + hex;
    }
    return "&#x" + hex.toUpperCase() + ";";
  });
}
__name(escapeHtml, "escapeHtml");
function textToHtml(str) {
  let html2 = escapeHtml(str).replace(/\n/g, "<br />");
  return "<div>" + html2 + "</div>";
}
__name(textToHtml, "textToHtml");
function htmlToText(str) {
  str = str.replace(/\r?\n/g, "").replace(/<\!\-\-.*?\-\->/gi, " ").replace(/<br\b[^>]*>/gi, "\n").replace(/<\/?(p|div|table|tr|td|th)\b[^>]*>/gi, "\n\n").replace(/<script\b[^>]*>.*?<\/script\b[^>]*>/gi, " ").replace(/^.*<body\b[^>]*>/i, "").replace(/^.*<\/head\b[^>]*>/i, "").replace(/^.*<\!doctype\b[^>]*>/i, "").replace(/<\/body\b[^>]*>.*$/i, "").replace(/<\/html\b[^>]*>.*$/i, "").replace(/<a\b[^>]*href\s*=\s*["']?([^\s"']+)[^>]*>/gi, " ($1) ").replace(/<\/?(span|em|i|strong|b|u|a)\b[^>]*>/gi, "").replace(/<li\b[^>]*>[\n\u0001\s]*/gi, "* ").replace(/<hr\b[^>]*>/g, "\n-------------\n").replace(/<[^>]*>/g, " ").replace(/\u0001/g, "\n").replace(/[ \t]+/g, " ").replace(/^\s+$/gm, "").replace(/\n\n+/g, "\n\n").replace(/^\n+/, "\n").replace(/\n+$/, "\n");
  str = decodeHTMLEntities(str);
  return str;
}
__name(htmlToText, "htmlToText");
function formatTextAddress(address) {
  return [].concat(address.name || []).concat(address.name ? `<${address.address}>` : address.address).join(" ");
}
__name(formatTextAddress, "formatTextAddress");
function formatTextAddresses(addresses) {
  let parts = [];
  let processAddress = /* @__PURE__ */ __name((address, partCounter) => {
    if (partCounter) {
      parts.push(", ");
    }
    if (address.group) {
      let groupStart = `${address.name}:`;
      let groupEnd = `;`;
      parts.push(groupStart);
      address.group.forEach(processAddress);
      parts.push(groupEnd);
    } else {
      parts.push(formatTextAddress(address));
    }
  }, "processAddress");
  addresses.forEach(processAddress);
  return parts.join("");
}
__name(formatTextAddresses, "formatTextAddresses");
function formatHtmlAddress(address) {
  return `<a href="mailto:${escapeHtml(address.address)}" class="postal-email-address">${escapeHtml(address.name || `<${address.address}>`)}</a>`;
}
__name(formatHtmlAddress, "formatHtmlAddress");
function formatHtmlAddresses(addresses) {
  let parts = [];
  let processAddress = /* @__PURE__ */ __name((address, partCounter) => {
    if (partCounter) {
      parts.push('<span class="postal-email-address-separator">, </span>');
    }
    if (address.group) {
      let groupStart = `<span class="postal-email-address-group">${escapeHtml(address.name)}:</span>`;
      let groupEnd = `<span class="postal-email-address-group">;</span>`;
      parts.push(groupStart);
      address.group.forEach(processAddress);
      parts.push(groupEnd);
    } else {
      parts.push(formatHtmlAddress(address));
    }
  }, "processAddress");
  addresses.forEach(processAddress);
  return parts.join(" ");
}
__name(formatHtmlAddresses, "formatHtmlAddresses");
function foldLines(str, lineLength, afterSpace) {
  str = (str || "").toString();
  lineLength = lineLength || 76;
  let pos = 0, len = str.length, result = "", line, match;
  while (pos < len) {
    line = str.substr(pos, lineLength);
    if (line.length < lineLength) {
      result += line;
      break;
    }
    if (match = line.match(/^[^\n\r]*(\r?\n|\r)/)) {
      line = match[0];
      result += line;
      pos += line.length;
      continue;
    } else if ((match = line.match(/(\s+)[^\s]*$/)) && match[0].length - (afterSpace ? (match[1] || "").length : 0) < line.length) {
      line = line.substr(0, line.length - (match[0].length - (afterSpace ? (match[1] || "").length : 0)));
    } else if (match = str.substr(pos + line.length).match(/^[^\s]+(\s*)/)) {
      line = line + match[0].substr(0, match[0].length - (!afterSpace ? (match[1] || "").length : 0));
    }
    result += line;
    pos += line.length;
    if (pos < len) {
      result += "\r\n";
    }
  }
  return result;
}
__name(foldLines, "foldLines");
function formatTextHeader(message) {
  let rows = [];
  if (message.from) {
    rows.push({ key: "From", val: formatTextAddress(message.from) });
  }
  if (message.subject) {
    rows.push({ key: "Subject", val: message.subject });
  }
  if (message.date) {
    let dateOptions = {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hour12: false
    };
    let dateStr = typeof Intl === "undefined" ? message.date : new Intl.DateTimeFormat("default", dateOptions).format(new Date(message.date));
    rows.push({ key: "Date", val: dateStr });
  }
  if (message.to && message.to.length) {
    rows.push({ key: "To", val: formatTextAddresses(message.to) });
  }
  if (message.cc && message.cc.length) {
    rows.push({ key: "Cc", val: formatTextAddresses(message.cc) });
  }
  if (message.bcc && message.bcc.length) {
    rows.push({ key: "Bcc", val: formatTextAddresses(message.bcc) });
  }
  let maxKeyLength = rows.map((r) => r.key.length).reduce((acc, cur) => {
    return cur > acc ? cur : acc;
  }, 0);
  rows = rows.flatMap((row) => {
    let sepLen = maxKeyLength - row.key.length;
    let prefix = `${row.key}: ${" ".repeat(sepLen)}`;
    let emptyPrefix = `${" ".repeat(row.key.length + 1)} ${" ".repeat(sepLen)}`;
    let foldedLines = foldLines(row.val, 80, true).split(/\r?\n/).map((line) => line.trim());
    return foldedLines.map((line, i) => `${i ? emptyPrefix : prefix}${line}`);
  });
  let maxLineLength = rows.map((r) => r.length).reduce((acc, cur) => {
    return cur > acc ? cur : acc;
  }, 0);
  let lineMarker = "-".repeat(maxLineLength);
  let template = `
${lineMarker}
${rows.join("\n")}
${lineMarker}
`;
  return template;
}
__name(formatTextHeader, "formatTextHeader");
function formatHtmlHeader(message) {
  let rows = [];
  if (message.from) {
    rows.push(
      `<div class="postal-email-header-key">From</div><div class="postal-email-header-value">${formatHtmlAddress(message.from)}</div>`
    );
  }
  if (message.subject) {
    rows.push(
      `<div class="postal-email-header-key">Subject</div><div class="postal-email-header-value postal-email-header-subject">${escapeHtml(
        message.subject
      )}</div>`
    );
  }
  if (message.date) {
    let dateOptions = {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hour12: false
    };
    let dateStr = typeof Intl === "undefined" ? message.date : new Intl.DateTimeFormat("default", dateOptions).format(new Date(message.date));
    rows.push(
      `<div class="postal-email-header-key">Date</div><div class="postal-email-header-value postal-email-header-date" data-date="${escapeHtml(
        message.date
      )}">${escapeHtml(dateStr)}</div>`
    );
  }
  if (message.to && message.to.length) {
    rows.push(
      `<div class="postal-email-header-key">To</div><div class="postal-email-header-value">${formatHtmlAddresses(message.to)}</div>`
    );
  }
  if (message.cc && message.cc.length) {
    rows.push(
      `<div class="postal-email-header-key">Cc</div><div class="postal-email-header-value">${formatHtmlAddresses(message.cc)}</div>`
    );
  }
  if (message.bcc && message.bcc.length) {
    rows.push(
      `<div class="postal-email-header-key">Bcc</div><div class="postal-email-header-value">${formatHtmlAddresses(message.bcc)}</div>`
    );
  }
  let template = `<div class="postal-email-header">${rows.length ? '<div class="postal-email-header-row">' : ""}${rows.join(
    '</div>\n<div class="postal-email-header-row">'
  )}${rows.length ? "</div>" : ""}</div>`;
  return template;
}
__name(formatHtmlHeader, "formatHtmlHeader");

// node_modules/postal-mime/src/address-parser.js
function _handleAddress(tokens, depth) {
  let isGroup = false;
  let state = "text";
  let address;
  let addresses = [];
  let data = {
    address: [],
    comment: [],
    group: [],
    text: [],
    textWasQuoted: []
    // Track which text tokens came from inside quotes
  };
  let i;
  let len;
  let insideQuotes = false;
  for (i = 0, len = tokens.length; i < len; i++) {
    let token = tokens[i];
    let prevToken = i ? tokens[i - 1] : null;
    if (token.type === "operator") {
      switch (token.value) {
        case "<":
          state = "address";
          insideQuotes = false;
          break;
        case "(":
          state = "comment";
          insideQuotes = false;
          break;
        case ":":
          state = "group";
          isGroup = true;
          insideQuotes = false;
          break;
        case '"':
          insideQuotes = !insideQuotes;
          state = "text";
          break;
        default:
          state = "text";
          insideQuotes = false;
          break;
      }
    } else if (token.value) {
      if (state === "address") {
        token.value = token.value.replace(/^[^<]*<\s*/, "");
      }
      if (prevToken && prevToken.noBreak && data[state].length) {
        data[state][data[state].length - 1] += token.value;
        if (state === "text" && insideQuotes) {
          data.textWasQuoted[data.textWasQuoted.length - 1] = true;
        }
      } else {
        data[state].push(token.value);
        if (state === "text") {
          data.textWasQuoted.push(insideQuotes);
        }
      }
    }
  }
  if (!data.text.length && data.comment.length) {
    data.text = data.comment;
    data.comment = [];
  }
  if (isGroup) {
    data.text = data.text.join(" ");
    let groupMembers = [];
    if (data.group.length) {
      let parsedGroup = addressParser(data.group.join(","), { _depth: depth + 1 });
      parsedGroup.forEach((member) => {
        if (member.group) {
          groupMembers = groupMembers.concat(member.group);
        } else {
          groupMembers.push(member);
        }
      });
    }
    addresses.push({
      name: decodeWords(data.text || address && address.name),
      group: groupMembers
    });
  } else {
    if (!data.address.length && data.text.length) {
      for (i = data.text.length - 1; i >= 0; i--) {
        if (!data.textWasQuoted[i] && data.text[i].match(/^[^@\s]+@[^@\s]+$/)) {
          data.address = data.text.splice(i, 1);
          data.textWasQuoted.splice(i, 1);
          break;
        }
      }
      let _regexHandler = /* @__PURE__ */ __name(function(address2) {
        if (!data.address.length) {
          data.address = [address2.trim()];
          return " ";
        } else {
          return address2;
        }
      }, "_regexHandler");
      if (!data.address.length) {
        for (i = data.text.length - 1; i >= 0; i--) {
          if (!data.textWasQuoted[i]) {
            data.text[i] = data.text[i].replace(/\s*\b[^@\s]+@[^\s]+\b\s*/, _regexHandler).trim();
            if (data.address.length) {
              break;
            }
          }
        }
      }
    }
    if (!data.text.length && data.comment.length) {
      data.text = data.comment;
      data.comment = [];
    }
    if (data.address.length > 1) {
      data.text = data.text.concat(data.address.splice(1));
    }
    data.text = data.text.join(" ");
    data.address = data.address.join(" ");
    if (!data.address && /^=\?[^=]+?=$/.test(data.text.trim())) {
      const decodedText = decodeWords(data.text);
      if (/<[^<>]+@[^<>]+>/.test(decodedText)) {
        const parsedSubAddresses = addressParser(decodedText);
        if (parsedSubAddresses && parsedSubAddresses.length) {
          return parsedSubAddresses;
        }
      }
      return [{ address: "", name: decodedText }];
    }
    address = {
      address: data.address || data.text || "",
      name: decodeWords(data.text || data.address || "")
    };
    if (address.address === address.name) {
      if ((address.address || "").match(/@/)) {
        address.name = "";
      } else {
        address.address = "";
      }
    }
    addresses.push(address);
  }
  return addresses;
}
__name(_handleAddress, "_handleAddress");
var Tokenizer = class {
  static {
    __name(this, "Tokenizer");
  }
  constructor(str) {
    this.str = (str || "").toString();
    this.operatorCurrent = "";
    this.operatorExpecting = "";
    this.node = null;
    this.escaped = false;
    this.list = [];
    this.operators = {
      '"': '"',
      "(": ")",
      "<": ">",
      ",": "",
      ":": ";",
      // Semicolons are not a legal delimiter per the RFC2822 grammar other
      // than for terminating a group, but they are also not valid for any
      // other use in this context.  Given that some mail clients have
      // historically allowed the semicolon as a delimiter equivalent to the
      // comma in their UI, it makes sense to treat them the same as a comma
      // when used outside of a group.
      ";": ""
    };
  }
  /**
   * Tokenizes the original input string
   *
   * @return {Array} An array of operator|text tokens
   */
  tokenize() {
    let list = [];
    for (let i = 0, len = this.str.length; i < len; i++) {
      let chr = this.str.charAt(i);
      let nextChr = i < len - 1 ? this.str.charAt(i + 1) : null;
      this.checkChar(chr, nextChr);
    }
    this.list.forEach((node) => {
      node.value = (node.value || "").toString().trim();
      if (node.value) {
        list.push(node);
      }
    });
    return list;
  }
  /**
   * Checks if a character is an operator or text and acts accordingly
   *
   * @param {String} chr Character from the address field
   */
  checkChar(chr, nextChr) {
    if (this.escaped) {
    } else if (chr === this.operatorExpecting) {
      this.node = {
        type: "operator",
        value: chr
      };
      if (nextChr && ![" ", "	", "\r", "\n", ",", ";"].includes(nextChr)) {
        this.node.noBreak = true;
      }
      this.list.push(this.node);
      this.node = null;
      this.operatorExpecting = "";
      this.escaped = false;
      return;
    } else if (!this.operatorExpecting && chr in this.operators) {
      this.node = {
        type: "operator",
        value: chr
      };
      this.list.push(this.node);
      this.node = null;
      this.operatorExpecting = this.operators[chr];
      this.escaped = false;
      return;
    } else if (this.operatorExpecting === '"' && chr === "\\") {
      this.escaped = true;
      return;
    }
    if (!this.node) {
      this.node = {
        type: "text",
        value: ""
      };
      this.list.push(this.node);
    }
    if (chr === "\n") {
      chr = " ";
    }
    if (chr.charCodeAt(0) >= 33 || [" ", "	"].includes(chr)) {
      this.node.value += chr;
    }
    this.escaped = false;
  }
};
var MAX_NESTED_GROUP_DEPTH = 50;
function addressParser(str, options) {
  options = options || {};
  let depth = options._depth || 0;
  if (depth > MAX_NESTED_GROUP_DEPTH) {
    return [];
  }
  let tokenizer = new Tokenizer(str);
  let tokens = tokenizer.tokenize();
  let addresses = [];
  let address = [];
  let parsedAddresses = [];
  tokens.forEach((token) => {
    if (token.type === "operator" && (token.value === "," || token.value === ";")) {
      if (address.length) {
        addresses.push(address);
      }
      address = [];
    } else {
      address.push(token);
    }
  });
  if (address.length) {
    addresses.push(address);
  }
  addresses.forEach((address2) => {
    address2 = _handleAddress(address2, depth);
    if (address2.length) {
      parsedAddresses = parsedAddresses.concat(address2);
    }
  });
  if (options.flatten) {
    let addresses2 = [];
    let walkAddressList = /* @__PURE__ */ __name((list) => {
      list.forEach((address2) => {
        if (address2.group) {
          return walkAddressList(address2.group);
        } else {
          addresses2.push(address2);
        }
      });
    }, "walkAddressList");
    walkAddressList(parsedAddresses);
    return addresses2;
  }
  return parsedAddresses;
}
__name(addressParser, "addressParser");
var address_parser_default = addressParser;

// node_modules/postal-mime/src/base64-encoder.js
function base64ArrayBuffer(arrayBuffer) {
  var base64 = "";
  var encodings = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var bytes = new Uint8Array(arrayBuffer);
  var byteLength = bytes.byteLength;
  var byteRemainder = byteLength % 3;
  var mainLength = byteLength - byteRemainder;
  var a, b, c, d;
  var chunk;
  for (var i = 0; i < mainLength; i = i + 3) {
    chunk = bytes[i] << 16 | bytes[i + 1] << 8 | bytes[i + 2];
    a = (chunk & 16515072) >> 18;
    b = (chunk & 258048) >> 12;
    c = (chunk & 4032) >> 6;
    d = chunk & 63;
    base64 += encodings[a] + encodings[b] + encodings[c] + encodings[d];
  }
  if (byteRemainder == 1) {
    chunk = bytes[mainLength];
    a = (chunk & 252) >> 2;
    b = (chunk & 3) << 4;
    base64 += encodings[a] + encodings[b] + "==";
  } else if (byteRemainder == 2) {
    chunk = bytes[mainLength] << 8 | bytes[mainLength + 1];
    a = (chunk & 64512) >> 10;
    b = (chunk & 1008) >> 4;
    c = (chunk & 15) << 2;
    base64 += encodings[a] + encodings[b] + encodings[c] + "=";
  }
  return base64;
}
__name(base64ArrayBuffer, "base64ArrayBuffer");

// node_modules/postal-mime/src/postal-mime.js
var MAX_NESTING_DEPTH = 256;
var MAX_HEADERS_SIZE = 2 * 1024 * 1024;
var MAX_RFC822_NESTING_DEPTH = 10;
function toCamelCase(key) {
  return key.replace(/-(.)/g, (o, c) => c.toUpperCase());
}
__name(toCamelCase, "toCamelCase");
function parseLimitOption(value, defaultValue, name) {
  if (value === void 0 || value === null) {
    return defaultValue;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative integer`);
  }
  return value;
}
__name(parseLimitOption, "parseLimitOption");
var PostalMime = class _PostalMime {
  static {
    __name(this, "PostalMime");
  }
  // async so that an invalid option rejects the returned promise instead of throwing
  // synchronously, which would escape a `.catch()` chain
  static async parse(buf, options) {
    const parser = new _PostalMime(options);
    return parser.parse(buf);
  }
  // rfc822NestingDepth is internal state that nested parsers receive from their parent.
  // It is deliberately a separate argument rather than an option, so that forwarding a
  // caller supplied options object can not seed it and switch the recursion limit off.
  constructor(options, rfc822NestingDepth = 0) {
    this.options = options || {};
    this.mimeOptions = {
      maxNestingDepth: parseLimitOption(this.options.maxNestingDepth, MAX_NESTING_DEPTH, "maxNestingDepth"),
      maxHeadersSize: parseLimitOption(this.options.maxHeadersSize, MAX_HEADERS_SIZE, "maxHeadersSize")
    };
    this.maxRfc822NestingDepth = parseLimitOption(
      this.options.maxRfc822NestingDepth,
      MAX_RFC822_NESTING_DEPTH,
      "maxRfc822NestingDepth"
    );
    this.rfc822NestingDepth = rfc822NestingDepth;
    this.root = this.currentNode = new MimeNode({
      postalMime: this,
      ...this.mimeOptions
    });
    this.boundaries = [];
    this.textContent = {};
    this.attachments = [];
    this.attachmentEncoding = (this.options.attachmentEncoding || "").toString().replace(/[-_\s]/g, "").trim().toLowerCase() || "arraybuffer";
    this.started = false;
  }
  async finalize() {
    await this.root.finalize();
  }
  async processLine(line, isFinal) {
    let boundaries = this.boundaries;
    if (boundaries.length && line.length > 2 && line[0] === 45 && line[1] === 45) {
      for (let i = boundaries.length - 1; i >= 0; i--) {
        let boundary = boundaries[i];
        if (line.length < boundary.value.length + 2) {
          continue;
        }
        let boundaryMatches = true;
        for (let j = 0; j < boundary.value.length; j++) {
          if (line[j + 2] !== boundary.value[j]) {
            boundaryMatches = false;
            break;
          }
        }
        if (!boundaryMatches) {
          continue;
        }
        let boundaryEnd = boundary.value.length + 2;
        let isTerminator = false;
        if (line.length >= boundary.value.length + 4 && line[boundary.value.length + 2] === 45 && line[boundary.value.length + 3] === 45) {
          isTerminator = true;
          boundaryEnd = boundary.value.length + 4;
        }
        let hasValidTrailing = true;
        for (let j = boundaryEnd; j < line.length; j++) {
          if (line[j] !== 32 && line[j] !== 9) {
            hasValidTrailing = false;
            break;
          }
        }
        if (!hasValidTrailing) {
          continue;
        }
        if (isTerminator) {
          await boundary.node.finalize();
          this.currentNode = boundary.node.parentNode || this.root;
        } else {
          await boundary.node.finalizeChildNodes();
          this.currentNode = new MimeNode({
            postalMime: this,
            parentNode: boundary.node,
            parentMultipartType: boundary.node.contentType.multipart,
            ...this.mimeOptions
          });
        }
        if (isFinal) {
          return this.finalize();
        }
        return;
      }
    }
    this.currentNode.feed(line);
    if (isFinal) {
      return this.finalize();
    }
  }
  readLine() {
    let startPos = this.readPos;
    let endPos = this.readPos;
    while (this.readPos < this.av.length) {
      const c = this.av[this.readPos++];
      if (c !== 13 && c !== 10) {
        endPos = this.readPos;
      }
      if (c === 10) {
        return {
          bytes: new Uint8Array(this.buf, startPos, endPos - startPos),
          done: this.readPos >= this.av.length
        };
      }
    }
    return {
      bytes: new Uint8Array(this.buf, startPos, endPos - startPos),
      done: this.readPos >= this.av.length
    };
  }
  async processNodeTree() {
    let textContent = {};
    let textTypes = /* @__PURE__ */ new Set();
    let textMap = this.textMap = /* @__PURE__ */ new Map();
    let forceRfc822Attachments = this.forceRfc822Attachments();
    let walk = /* @__PURE__ */ __name(async (node, alternative, related) => {
      alternative = alternative || false;
      related = related || false;
      if (!node.contentType.multipart) {
        const inlineRfc822 = this.isInlineMessageRfc822(node) && !forceRfc822Attachments;
        const rfc822DepthExceeded = inlineRfc822 && this.rfc822NestingDepth >= this.maxRfc822NestingDepth;
        if (inlineRfc822 && !rfc822DepthExceeded) {
          const subParser = new _PostalMime(
            {
              // Only the limits are inherited. Options that decide how a part
              // is classified stay with the parser that was configured.
              ...this.mimeOptions,
              maxRfc822NestingDepth: this.maxRfc822NestingDepth,
              // attachments are encoded by the parent parser, keep raw buffers here
              attachmentEncoding: "arraybuffer"
            },
            this.rfc822NestingDepth + 1
          );
          node.subMessage = await subParser.parse(node.content);
          if (!textMap.has(node)) {
            textMap.set(node, {});
          }
          let textEntry = textMap.get(node);
          if (node.subMessage.text || !node.subMessage.html) {
            textEntry.plain = textEntry.plain || [];
            textEntry.plain.push({ type: "subMessage", value: node.subMessage });
            textTypes.add("plain");
          }
          if (node.subMessage.html) {
            textEntry.html = textEntry.html || [];
            textEntry.html.push({ type: "subMessage", value: node.subMessage });
            textTypes.add("html");
          }
          if (subParser.textMap) {
            subParser.textMap.forEach((subTextEntry, subTextNode) => {
              textMap.set(subTextNode, subTextEntry);
            });
          }
          for (let attachment of node.subMessage.attachments || []) {
            this.attachments.push(attachment);
          }
        } else if (this.isInlineTextNode(node)) {
          let textType = node.contentType.parsed.value.substr(node.contentType.parsed.value.indexOf("/") + 1);
          let selectorNode = alternative || node;
          if (!textMap.has(selectorNode)) {
            textMap.set(selectorNode, {});
          }
          let textEntry = textMap.get(selectorNode);
          textEntry[textType] = textEntry[textType] || [];
          textEntry[textType].push({ type: "text", value: node.getTextContent() });
          textTypes.add(textType);
        } else if (node.content) {
          const filename = node.contentDisposition?.parsed?.params?.filename || node.contentType.parsed.params.name || null;
          const attachment = {
            filename: filename ? decodeWords(filename) : null,
            mimeType: node.contentType.parsed.value,
            disposition: node.contentDisposition?.parsed?.value || null
          };
          if (related && node.contentId && !rfc822DepthExceeded) {
            attachment.related = true;
          }
          if (rfc822DepthExceeded) {
            attachment.rfc822DepthExceeded = true;
          }
          if (node.contentDescription) {
            attachment.description = node.contentDescription;
          }
          if (node.contentId) {
            attachment.contentId = node.contentId;
          }
          switch (node.contentType.parsed.value) {
            // Special handling for calendar events
            case "text/calendar":
            case "application/ics": {
              if (node.contentType.parsed.params.method) {
                attachment.method = node.contentType.parsed.params.method.toString().toUpperCase().trim();
              }
              const decodedText = node.getTextContent().replace(/\r?\n/g, "\n").replace(/\n*$/, "\n");
              attachment.content = textEncoder.encode(decodedText);
              break;
            }
            // Regular attachments
            default:
              attachment.content = node.content;
          }
          this.attachments.push(attachment);
        }
      } else if (node.contentType.multipart === "alternative") {
        alternative = node;
      } else if (node.contentType.multipart === "related") {
        related = node;
      }
      for (let childNode of node.childNodes) {
        await walk(childNode, alternative, related);
      }
    }, "walk");
    await walk(this.root, false, false);
    textMap.forEach((mapEntry) => {
      textTypes.forEach((textType) => {
        if (!textContent[textType]) {
          textContent[textType] = [];
        }
        if (mapEntry[textType]) {
          mapEntry[textType].forEach((textEntry) => {
            switch (textEntry.type) {
              case "text":
                textContent[textType].push(textEntry.value);
                break;
              case "subMessage":
                {
                  switch (textType) {
                    case "html":
                      textContent[textType].push(formatHtmlHeader(textEntry.value));
                      break;
                    case "plain":
                      textContent[textType].push(formatTextHeader(textEntry.value));
                      break;
                  }
                }
                break;
            }
          });
        } else {
          let alternativeType;
          switch (textType) {
            case "html":
              alternativeType = "plain";
              break;
            case "plain":
              alternativeType = "html";
              break;
          }
          (mapEntry[alternativeType] || []).forEach((textEntry) => {
            switch (textEntry.type) {
              case "text":
                switch (textType) {
                  case "html":
                    textContent[textType].push(textToHtml(textEntry.value));
                    break;
                  case "plain":
                    textContent[textType].push(htmlToText(textEntry.value));
                    break;
                }
                break;
              case "subMessage":
                {
                  switch (textType) {
                    case "html":
                      textContent[textType].push(formatHtmlHeader(textEntry.value));
                      break;
                    case "plain":
                      textContent[textType].push(formatTextHeader(textEntry.value));
                      break;
                  }
                }
                break;
            }
          });
        }
      });
    });
    Object.keys(textContent).forEach((textType) => {
      textContent[textType] = textContent[textType].join("\n");
    });
    this.textContent = textContent;
  }
  isInlineTextNode(node) {
    if (node.contentDisposition?.parsed?.value === "attachment") {
      return false;
    }
    switch (node.contentType.parsed?.value) {
      case "text/html":
      case "text/plain":
        return true;
      case "text/calendar":
      case "text/csv":
      default:
        return false;
    }
  }
  isInlineMessageRfc822(node) {
    if (node.contentType.parsed?.value !== "message/rfc822") {
      return false;
    }
    let disposition = node.contentDisposition?.parsed?.value || (this.options.rfc822Attachments ? "attachment" : "inline");
    return disposition === "inline";
  }
  // Check if this is a specially crafted report email where message/rfc822 content should not be inlined
  forceRfc822Attachments() {
    if (this.options.forceRfc822Attachments) {
      return true;
    }
    let forceRfc822Attachments = false;
    let walk = /* @__PURE__ */ __name((node) => {
      if (!node.contentType.multipart) {
        if (node.contentType.parsed && ["message/delivery-status", "message/feedback-report"].includes(node.contentType.parsed.value)) {
          forceRfc822Attachments = true;
        }
      }
      for (let childNode of node.childNodes) {
        walk(childNode);
      }
    }, "walk");
    walk(this.root);
    return forceRfc822Attachments;
  }
  async resolveStream(stream) {
    let chunkLen = 0;
    let chunks = [];
    const reader = stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      chunks.push(value);
      chunkLen += value.length;
    }
    const result = new Uint8Array(chunkLen);
    let chunkPointer = 0;
    for (let chunk of chunks) {
      result.set(chunk, chunkPointer);
      chunkPointer += chunk.length;
    }
    return result;
  }
  async parse(buf) {
    if (this.started) {
      throw new Error("Can not reuse parser, create a new PostalMime object");
    }
    this.started = true;
    if (buf && typeof buf.getReader === "function") {
      buf = await this.resolveStream(buf);
    }
    buf = buf || new ArrayBuffer(0);
    if (typeof buf === "string") {
      buf = textEncoder.encode(buf);
    }
    if (buf instanceof Blob || Object.prototype.toString.call(buf) === "[object Blob]") {
      buf = await blobToArrayBuffer(buf);
    }
    if (buf.buffer instanceof ArrayBuffer) {
      buf = new Uint8Array(buf).buffer;
    }
    this.buf = buf;
    this.av = new Uint8Array(buf);
    this.readPos = 0;
    while (this.readPos < this.av.length) {
      const line = this.readLine();
      await this.processLine(line.bytes, line.done);
    }
    await this.processNodeTree();
    const message = {
      headers: this.root.headers.map((entry) => ({ key: entry.key, originalKey: entry.originalKey, value: entry.value })).reverse()
    };
    for (const key of ["from", "sender"]) {
      const addressHeader = this.root.headers.find((line) => line.key === key);
      if (addressHeader && addressHeader.value) {
        const addresses = address_parser_default(addressHeader.value);
        if (addresses && addresses.length) {
          message[key] = addresses[0];
        }
      }
    }
    for (const key of ["delivered-to", "return-path"]) {
      const addressHeader = this.root.headers.find((line) => line.key === key);
      if (addressHeader && addressHeader.value) {
        const addresses = address_parser_default(addressHeader.value);
        if (addresses && addresses.length && addresses[0].address) {
          const camelKey = toCamelCase(key);
          message[camelKey] = addresses[0].address;
        }
      }
    }
    for (const key of ["to", "cc", "bcc", "reply-to"]) {
      const addressHeaders = this.root.headers.filter((line) => line.key === key);
      let addresses = [];
      addressHeaders.filter((entry) => entry && entry.value).map((entry) => address_parser_default(entry.value)).forEach((parsed) => addresses = addresses.concat(parsed || []));
      if (addresses && addresses.length) {
        const camelKey = toCamelCase(key);
        message[camelKey] = addresses;
      }
    }
    for (const key of ["subject", "message-id", "in-reply-to", "references"]) {
      const header = this.root.headers.find((line) => line.key === key);
      if (header && header.value) {
        const camelKey = toCamelCase(key);
        message[camelKey] = decodeWords(header.value);
      }
    }
    let dateHeader = this.root.headers.find((line) => line.key === "date");
    if (dateHeader) {
      let date = new Date(dateHeader.value);
      if (date.toString() === "Invalid Date") {
        date = dateHeader.value;
      } else {
        date = date.toISOString();
      }
      message.date = date;
    }
    if (this.textContent?.html) {
      message.html = this.textContent.html;
    }
    if (this.textContent?.plain) {
      message.text = this.textContent.plain;
    }
    message.attachments = this.attachments;
    message.headerLines = (this.root.rawHeaderLines || []).slice().reverse();
    switch (this.attachmentEncoding) {
      case "arraybuffer":
        break;
      case "base64":
        for (let attachment of message.attachments || []) {
          if (attachment?.content) {
            attachment.content = base64ArrayBuffer(attachment.content);
            attachment.encoding = "base64";
          }
        }
        break;
      case "utf8":
        let attachmentDecoder = new TextDecoder("utf8");
        for (let attachment of message.attachments || []) {
          if (attachment?.content) {
            attachment.content = attachmentDecoder.decode(attachment.content);
            attachment.encoding = "utf8";
          }
        }
        break;
      default:
        throw new Error("Unknown attachment encoding");
    }
    return message;
  }
};

// src/util.ts
var HttpError = class extends Error {
  constructor(status, code, message, extra) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
  status;
  code;
  extra;
  static {
    __name(this, "HttpError");
  }
};
function json(data, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}
__name(json, "json");
function errorResponse(err) {
  if (err instanceof HttpError) {
    const headers = {};
    if (err.status === 429 && err.extra?.retryAfter) {
      headers["retry-after"] = String(err.extra.retryAfter);
    }
    return json({ ok: false, error: err.code, message: err.message, ...err.extra ?? {} }, { status: err.status, headers });
  }
  console.error("unhandled error", err);
  return json({ ok: false, error: "internal_error", message: "\u670D\u52A1\u5668\u5185\u90E8\u9519\u8BEF" }, { status: 500 });
}
__name(errorResponse, "errorResponse");
async function readJson(req, maxBytes = 16 * 1024) {
  const len = Number(req.headers.get("content-length") || "0");
  if (len > maxBytes) throw new HttpError(413, "payload_too_large", "\u8BF7\u6C42\u4F53\u8FC7\u5927");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "payload_too_large", "\u8BF7\u6C42\u4F53\u8FC7\u5927");
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not object");
    return v;
  } catch {
    throw new HttpError(400, "bad_json", "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON");
  }
}
__name(readJson, "readJson");
function clientIp(req) {
  return req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "0.0.0.0";
}
__name(clientIp, "clientIp");
function parseCookies(req) {
  const out = {};
  const raw = req.headers.get("cookie");
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && !(k in out)) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}
__name(parseCookies, "parseCookies");
function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "Secure"];
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  parts.push(`SameSite=${opts.sameSite ?? "Strict"}`);
  if (opts.maxAge !== void 0) parts.push(`Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`);
  return parts.join("; ");
}
__name(serializeCookie, "serializeCookie");
var enc = new TextEncoder();
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
  return s;
}
__name(toHex, "toHex");
function b64url(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64url, "b64url");
function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}
__name(randomBytes, "randomBytes");
function randomId(bytes = 16) {
  return toHex(randomBytes(bytes));
}
__name(randomId, "randomId");
async function sha256(data) {
  const input = typeof data === "string" ? enc.encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", input));
}
__name(sha256, "sha256");
var keyCache = /* @__PURE__ */ new Map();
function hmacKey(secret) {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    keyCache.set(secret, k);
  }
  return k;
}
__name(hmacKey, "hmacKey");
async function hmac(secret, message) {
  const key = await hmacKey(secret);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}
__name(hmac, "hmac");
async function safeEqual(a, b) {
  const [da, db] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i];
  return diff === 0;
}
__name(safeEqual, "safeEqual");
function escapeHtml2(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml2, "escapeHtml");
function scriptJson(v) {
  return JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
__name(scriptJson, "scriptJson");
function now() {
  return Date.now();
}
__name(now, "now");
function clampInt(v, min, max, fallback) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
__name(clampInt, "clampInt");
function assertSameOrigin(req) {
  const origin = req.headers.get("origin");
  const url = new URL(req.url);
  if (origin) {
    if (origin !== url.origin) throw new HttpError(403, "bad_origin", "\u8DE8\u7AD9\u8BF7\u6C42\u88AB\u62D2\u7EDD");
    return;
  }
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new HttpError(403, "bad_origin", "\u8DE8\u7AD9\u8BF7\u6C42\u88AB\u62D2\u7EDD");
  }
}
__name(assertSameOrigin, "assertSameOrigin");

// src/address.ts
var RESERVED = /* @__PURE__ */ new Set([
  "admin",
  "administrator",
  "postmaster",
  "hostmaster",
  "webmaster",
  "abuse",
  "root",
  "security",
  "ssladmin",
  "ssladministrator",
  "sslwebmaster",
  "ssl-admin",
  "mailerdaemon",
  "mailer-daemon",
  "noreply",
  "no-reply",
  "nobody",
  "daemon",
  "system",
  "support",
  "info",
  "billing",
  "sales",
  "help",
  "contact",
  "dmarc",
  "ftp",
  "www",
  "mail",
  "email",
  "smtp",
  "imap",
  "pop",
  "pop3",
  "dns",
  "ns",
  "dev",
  "api",
  "staff",
  "owner",
  "operator",
  "sysadmin",
  "tmail",
  "test"
]);
var RANDOM_PREFIX_LEN = 12;
var ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
function randomPrefix(len = RANDOM_PREFIX_LEN) {
  let out = "";
  const buf = new Uint8Array(len * 2);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < len; i++) {
      if (buf[i] < 252) out += ALPHABET[buf[i] % 36];
    }
  }
  return out;
}
__name(randomPrefix, "randomPrefix");
function isReservedLocal(local) {
  const l = local.toLowerCase();
  const base = l.split("+")[0];
  return RESERVED.has(l) || RESERVED.has(base);
}
__name(isReservedLocal, "isReservedLocal");
function validateCustomPrefix(input) {
  if (typeof input !== "string") throw new HttpError(400, "bad_prefix", "\u524D\u7F00\u683C\u5F0F\u4E0D\u6B63\u786E");
  const p = input.trim().toLowerCase();
  if (!/^[a-z0-9]{3,30}$/.test(p)) {
    throw new HttpError(400, "bad_prefix", "\u524D\u7F00\u53EA\u80FD\u662F 3-30 \u4F4D\u5C0F\u5199\u5B57\u6BCD\u6216\u6570\u5B57");
  }
  if (isReservedLocal(p)) throw new HttpError(400, "reserved_prefix", "\u8BE5\u524D\u7F00\u4E3A\u4FDD\u7559\u8BCD\uFF0C\u4E0D\u80FD\u4F7F\u7528");
  return p;
}
__name(validateCustomPrefix, "validateCustomPrefix");
var ADDRESS_RE = /^[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]+\.)+[a-z0-9-]{2,63}$/;
function normalizeAddress(input) {
  if (typeof input !== "string") throw new HttpError(400, "bad_address", "\u90AE\u7BB1\u5730\u5740\u683C\u5F0F\u4E0D\u6B63\u786E");
  let a = input.trim().toLowerCase();
  try {
    a = decodeURIComponent(a);
  } catch {
  }
  if (a.length > 254 || !ADDRESS_RE.test(a)) throw new HttpError(400, "bad_address", "\u90AE\u7BB1\u5730\u5740\u683C\u5F0F\u4E0D\u6B63\u786E");
  if (isReservedLocal(a.slice(0, a.indexOf("@")))) throw new HttpError(400, "reserved_address", "\u4FDD\u7559\u5730\u5740\u4E0D\u53EF\u67E5\u770B");
  return a;
}
__name(normalizeAddress, "normalizeAddress");
function splitAddress(addr) {
  const i = addr.lastIndexOf("@");
  return { local: addr.slice(0, i), domain: addr.slice(i + 1) };
}
__name(splitAddress, "splitAddress");

// src/code.ts
var KEYWORDS = [
  "\u9A8C\u8BC1\u7801",
  "\u9A57\u8B49\u78BC",
  "\u6821\u9A8C\u7801",
  "\u6821\u9A57\u78BC",
  "\u52A8\u6001\u7801",
  "\u52D5\u614B\u78BC",
  "\u52A8\u6001\u5BC6\u7801",
  "\u786E\u8BA4\u7801",
  "\u78BA\u8A8D\u78BC",
  "\u6FC0\u6D3B\u7801",
  "\u5B89\u5168\u7801",
  "\u767B\u5F55\u7801",
  "\u767B\u5165\u7801",
  "\u8BA4\u8BC1\u7801",
  "\u8A8D\u8B49\u78BC",
  "\u6388\u6743\u7801",
  "\u77ED\u4FE1\u7801",
  "\u53E3\u4EE4",
  "\u9A8C\u8BC1\u4EE3\u7801",
  "\u4EE3\u7801",
  "verification code",
  "verify code",
  "security code",
  "confirmation code",
  "login code",
  "sign-in code",
  "sign in code",
  "access code",
  "auth code",
  "authentication code",
  "one-time code",
  "one time code",
  "one-time password",
  "one time password",
  "one-time passcode",
  "passcode",
  "otp",
  "pin",
  "code",
  "\u8A8D\u8A3C\u30B3\u30FC\u30C9",
  "\u78BA\u8A8D\u30B3\u30FC\u30C9",
  "\uC778\uC99D\uBC88\uD638",
  "\uC778\uC99D \uCF54\uB4DC"
];
var KW_RE = new RegExp(
  KEYWORDS.sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[\\s-]?")).join("|"),
  "gi"
);
var CAND_RE = /(?<![A-Za-z0-9])(\d{3}[ -]\d{3}|[A-Za-z0-9]{4,8})(?![A-Za-z0-9])/g;
function isGoodCandidate(raw, after) {
  const c = raw.replace(/[ -]/g, "");
  if (!/\d/.test(c)) return null;
  if (c.length < 4 || c.length > 8) return null;
  if (/[a-z]/.test(c)) return null;
  if (/^[\/:.年月日]\s*\d/.test(after)) return null;
  if (/^\d{4}$/.test(c) && /^(19|20)\d{2}$/.test(c) && /^\s*[年\-/]/.test(after)) return null;
  return c;
}
__name(isGoodCandidate, "isGoodCandidate");
function findNear(text) {
  KW_RE.lastIndex = 0;
  let m;
  const backCandidates = [];
  while (m = KW_RE.exec(text)) {
    const end = m.index + m[0].length;
    const fwd = text.slice(end, end + 48);
    CAND_RE.lastIndex = 0;
    let c;
    while (c = CAND_RE.exec(fwd)) {
      const ok = isGoodCandidate(c[1], fwd.slice(c.index + c[0].length));
      if (ok) return ok;
    }
    const startBack = Math.max(0, m.index - 40);
    const back = text.slice(startBack, m.index);
    CAND_RE.lastIndex = 0;
    let last = null;
    while (c = CAND_RE.exec(back)) {
      const ok = isGoodCandidate(c[1], back.slice(c.index + c[0].length));
      if (ok) last = ok;
    }
    if (last) backCandidates.push(last);
  }
  return backCandidates[0] ?? null;
}
__name(findNear, "findNear");
function htmlToText2(html2) {
  return html2.replace(/<(script|style|head|title)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/[ \t\r\f\v]+/g, " ").replace(/\n\s+/g, "\n").trim();
}
__name(htmlToText2, "htmlToText");
function extractCode(subject, text) {
  const s = (subject || "").slice(0, 500);
  const t = (text || "").slice(0, 2e4);
  const near = findNear(s) ?? findNear(t);
  if (near) return near;
  KW_RE.lastIndex = 0;
  if (KW_RE.test(s) || (KW_RE.lastIndex = 0, KW_RE.test(t))) {
    const six = `${s}
${t}`.match(/(?<![\d.\-/:])\d{6}(?![\d.\-/:])/g);
    if (six && new Set(six).size === 1) return six[0];
  }
  return null;
}
__name(extractCode, "extractCode");

// src/settings.ts
var DEFAULTS = {
  siteName: "TMail",
  siteSubtitle: "\u4E34\u65F6\u90AE\u7BB1 \xB7 \u53EA\u6536\u4E0D\u53D1 \xB7 \u5230\u671F\u81EA\u52A8\u9500\u6BC1",
  turnstileEnabled: false,
  turnstileSiteKey: "",
  customPrefixEnabled: false,
  retentionHours: 24,
  maxPerAddress: 20,
  maxMessageKB: 5120,
  bgOpacity: 100,
  bgVersion: ""
};
var LIMITS = {
  retentionHours: [1, 720],
  maxPerAddress: [1, 200],
  maxMessageKB: [64, 25 * 1024],
  bgOpacity: [0, 100],
  siteName: 40,
  siteSubtitle: 120,
  siteKey: 100
};
var KEY_MAP = {
  siteName: "site_name",
  siteSubtitle: "site_subtitle",
  turnstileEnabled: "turnstile_enabled",
  turnstileSiteKey: "turnstile_site_key",
  customPrefixEnabled: "custom_prefix_enabled",
  retentionHours: "retention_hours",
  maxPerAddress: "max_per_address",
  maxMessageKB: "max_message_kb",
  bgOpacity: "bg_opacity",
  bgVersion: "bg_version"
};
async function loadSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const raw = new Map(results.map((r) => [r.key, r.value]));
  const get = /* @__PURE__ */ __name((k) => raw.get(KEY_MAP[k]), "get");
  const bool = /* @__PURE__ */ __name((k, d) => {
    const v = get(k);
    return v === void 0 ? d : v === "1" || v === "true";
  }, "bool");
  return {
    siteName: get("siteName") ?? DEFAULTS.siteName,
    siteSubtitle: get("siteSubtitle") ?? DEFAULTS.siteSubtitle,
    turnstileEnabled: bool("turnstileEnabled", DEFAULTS.turnstileEnabled),
    turnstileSiteKey: get("turnstileSiteKey") ?? "",
    customPrefixEnabled: bool("customPrefixEnabled", DEFAULTS.customPrefixEnabled),
    retentionHours: clampInt(get("retentionHours"), ...LIMITS.retentionHours, DEFAULTS.retentionHours),
    maxPerAddress: clampInt(get("maxPerAddress"), ...LIMITS.maxPerAddress, DEFAULTS.maxPerAddress),
    maxMessageKB: clampInt(get("maxMessageKB"), ...LIMITS.maxMessageKB, DEFAULTS.maxMessageKB),
    bgOpacity: clampInt(get("bgOpacity"), ...LIMITS.bgOpacity, DEFAULTS.bgOpacity),
    bgVersion: get("bgVersion") ?? ""
  };
}
__name(loadSettings, "loadSettings");
async function saveSettings(env, patch) {
  const ts = now();
  const stmts = [];
  for (const [field, value] of Object.entries(patch)) {
    if (value === void 0) continue;
    const key = KEY_MAP[field];
    if (!key) continue;
    const v = typeof value === "boolean" ? value ? "1" : "0" : String(value);
    stmts.push(
      env.DB.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).bind(key, v, ts)
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
}
__name(saveSettings, "saveSettings");
function parseSettingsPatch(body) {
  const p = {};
  const str = /* @__PURE__ */ __name((k, max) => {
    const v = body[k];
    if (v === void 0) return void 0;
    if (typeof v !== "string") throw new HttpError(400, "bad_field", `${k} \u5FC5\u987B\u662F\u5B57\u7B26\u4E32`);
    const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (t.length > max) throw new HttpError(400, "bad_field", `${k} \u6700\u957F ${max} \u4E2A\u5B57\u7B26`);
    return t;
  }, "str");
  const bool = /* @__PURE__ */ __name((k) => {
    const v = body[k];
    if (v === void 0) return void 0;
    if (typeof v !== "boolean") throw new HttpError(400, "bad_field", `${k} \u5FC5\u987B\u662F\u5E03\u5C14\u503C`);
    return v;
  }, "bool");
  const int = /* @__PURE__ */ __name((k) => {
    const v = body[k];
    if (v === void 0) return void 0;
    const [min, max] = LIMITS[k];
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new HttpError(400, "bad_field", `${k} \u5FC5\u987B\u662F ${min}-${max} \u4E4B\u95F4\u7684\u6574\u6570`);
    }
    return n;
  }, "int");
  const siteName = str("siteName", LIMITS.siteName);
  if (siteName !== void 0) {
    if (!siteName) throw new HttpError(400, "bad_field", "\u7F51\u7AD9\u540D\u4E0D\u80FD\u4E3A\u7A7A");
    p.siteName = siteName;
  }
  p.siteSubtitle = str("siteSubtitle", LIMITS.siteSubtitle);
  p.turnstileEnabled = bool("turnstileEnabled");
  const siteKey = str("turnstileSiteKey", LIMITS.siteKey);
  if (siteKey !== void 0) {
    if (siteKey && !/^[0-9A-Za-z_-]+$/.test(siteKey)) throw new HttpError(400, "bad_field", "Site Key \u683C\u5F0F\u4E0D\u6B63\u786E");
    p.turnstileSiteKey = siteKey;
  }
  p.customPrefixEnabled = bool("customPrefixEnabled");
  p.retentionHours = int("retentionHours");
  p.maxPerAddress = int("maxPerAddress");
  p.maxMessageKB = int("maxMessageKB");
  p.bgOpacity = int("bgOpacity");
  return p;
}
__name(parseSettingsPatch, "parseSettingsPatch");
function turnstileState(env, s) {
  if (!s.turnstileEnabled) return { active: false, error: null };
  const missing = [];
  if (!s.turnstileSiteKey) missing.push("Site Key\uFF08\u540E\u53F0\u586B\u5199\uFF09");
  if (!env.TURNSTILE_SECRET_KEY) missing.push("TURNSTILE_SECRET_KEY\uFF08\u73AF\u5883\u53D8\u91CF secret\uFF09");
  if (missing.length) {
    return { active: false, error: `Turnstile \u5DF2\u5F00\u542F\u4F46\u7F3A\u5C11\uFF1A${missing.join("\u3001")}\u3002\u524D\u53F0\u6682\u65F6\u6309\u201C\u5173\u95ED\u201D\u5904\u7406\uFF0C\u4E0D\u4F1A\u88AB\u9501\u6B7B\u3002` };
  }
  return { active: true, error: null };
}
__name(turnstileState, "turnstileState");
async function listDomains(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, domain, enabled, is_default, created_at FROM domains ORDER BY is_default DESC, domain ASC"
  ).all();
  return results;
}
__name(listDomains, "listDomains");
async function enabledDomains(env) {
  const { results } = await env.DB.prepare(
    "SELECT domain, is_default FROM domains WHERE enabled = 1 ORDER BY is_default DESC, domain ASC"
  ).all();
  const domains = results.map((r) => r.domain);
  const def = results.find((r) => r.is_default === 1)?.domain ?? domains[0] ?? null;
  return { domains, defaultDomain: def };
}
__name(enabledDomains, "enabledDomains");
function normalizeDomain(input) {
  if (typeof input !== "string") throw new HttpError(400, "bad_domain", "\u57DF\u540D\u683C\u5F0F\u4E0D\u6B63\u786E");
  let d = input.trim().toLowerCase().replace(/^@/, "").replace(/\.$/, "");
  if (!d || d.length > 253) throw new HttpError(400, "bad_domain", "\u57DF\u540D\u683C\u5F0F\u4E0D\u6B63\u786E");
  try {
    d = new URL(`http://${d}`).hostname;
  } catch {
    throw new HttpError(400, "bad_domain", "\u57DF\u540D\u683C\u5F0F\u4E0D\u6B63\u786E");
  }
  const re = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
  if (!re.test(d)) throw new HttpError(400, "bad_domain", "\u57DF\u540D\u683C\u5F0F\u4E0D\u6B63\u786E");
  return d;
}
__name(normalizeDomain, "normalizeDomain");

// src/mail.ts
var MAX_HTML_BYTES = 900 * 1024;
var MAX_TEXT_BYTES = 300 * 1024;
var MAX_SUBJECT = 500;
var enc2 = new TextEncoder();
var dec = new TextDecoder();
function truncateBytes(s, max) {
  const b = enc2.encode(s);
  if (b.length <= max) return s;
  return dec.decode(b.slice(0, max)).replace(/\uFFFD+$/, "") + "\n\u2026[\u5185\u5BB9\u8FC7\u957F\u5DF2\u622A\u65AD]";
}
__name(truncateBytes, "truncateBytes");
function clean(s, max) {
  return (s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);
}
__name(clean, "clean");
async function handleEmail(message, env) {
  const to = (message.to || "").trim().toLowerCase();
  const at = to.lastIndexOf("@");
  if (at <= 0) {
    message.setReject("Invalid recipient");
    return;
  }
  const { local, domain } = splitAddress(to);
  const dom = await env.DB.prepare("SELECT 1 AS ok FROM domains WHERE domain = ?1 AND enabled = 1").bind(domain).first();
  if (!dom) {
    message.setReject("Recipient domain not accepted here");
    return;
  }
  if (isReservedLocal(local)) {
    message.setReject("Mailbox unavailable");
    return;
  }
  const settings = await loadSettings(env);
  const maxBytes = settings.maxMessageKB * 1024;
  if (message.rawSize > maxBytes) {
    message.setReject(`Message too large (limit ${settings.maxMessageKB} KB)`);
    return;
  }
  const raw = await new Response(message.raw).arrayBuffer();
  if (raw.byteLength > maxBytes) {
    message.setReject(`Message too large (limit ${settings.maxMessageKB} KB)`);
    return;
  }
  let parsed;
  try {
    parsed = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer" });
  } catch (e) {
    console.error("MIME parse failed", e);
    message.setReject("Malformed message");
    return;
  }
  const subject = clean(parsed.subject, MAX_SUBJECT);
  const html2 = parsed.html ? truncateBytes(parsed.html, MAX_HTML_BYTES) : "";
  let text = parsed.text ?? "";
  if (!text.trim() && parsed.html) text = htmlToText2(parsed.html);
  text = truncateBytes(clean(text, 1e7), MAX_TEXT_BYTES);
  const code = extractCode(subject, text);
  const attachments = (parsed.attachments ?? []).slice(0, 100).map((a) => ({
    filename: clean(a.filename || "(\u672A\u547D\u540D)", 200),
    mimeType: clean(a.mimeType || "application/octet-stream", 100),
    size: a.content instanceof ArrayBuffer ? a.content.byteLength : typeof a.content === "string" ? a.content.length : 0,
    inline: a.disposition === "inline" || !!a.contentId
  }));
  const fromAddr = clean(parsed.from?.address || message.from || "", 320).toLowerCase();
  const fromName = clean(parsed.from?.name || "", 200);
  const received = now();
  const expires = received + settings.retentionHours * 3600 * 1e3;
  const id = randomId(16);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO messages (id, address, envelope_from, from_addr, from_name, subject, text_body, html_body, code, attachments, size, received_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
    ).bind(
      id,
      to,
      clean(message.from, 320).toLowerCase(),
      fromAddr,
      fromName,
      subject,
      text,
      html2,
      code,
      JSON.stringify(attachments),
      raw.byteLength,
      received,
      expires
    ),
    // Keep only the newest N messages for this address (oldest are dropped).
    env.DB.prepare(
      `DELETE FROM messages WHERE address = ?1 AND id NOT IN (
         SELECT id FROM messages WHERE address = ?1 ORDER BY received_at DESC, id DESC LIMIT ?2)`
    ).bind(to, settings.maxPerAddress)
  ]);
}
__name(handleEmail, "handleEmail");
async function cleanup(env) {
  const t = now();
  const [m, r] = await env.DB.batch([
    env.DB.prepare("DELETE FROM messages WHERE expires_at <= ?1").bind(t),
    env.DB.prepare("DELETE FROM rate_limits WHERE reset_at <= ?1").bind(t)
  ]);
  console.log(`cleanup: removed ${m.meta.changes ?? 0} messages, ${r.meta.changes ?? 0} rate-limit rows`);
}
__name(cleanup, "cleanup");

// src/ratelimit.ts
var RULES = {
  login: { bucket: "login", limit: 5, windowSec: 15 * 60 },
  // failed attempts per IP (/64 for IPv6)
  generate: { bucket: "gen", limit: 30, windowSec: 10 * 60 },
  turnstile: { bucket: "ts", limit: 20, windowSec: 10 * 60 },
  clear: { bucket: "clear", limit: 30, windowSec: 10 * 60 },
  admin: { bucket: "admin", limit: 120, windowSec: 60 },
  read: { bucket: "read", limit: 120, windowSec: 60 },
  html: { bucket: "html", limit: 60, windowSec: 60 }
};
function ipBucket(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
__name(ipBucket, "ipBucket");
async function bump(env, key, windowSec) {
  const t = now();
  const reset = t + windowSec * 1e3;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count    = CASE WHEN rate_limits.reset_at <= ?3 THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= ?3 THEN ?2 ELSE rate_limits.reset_at END
     RETURNING count, reset_at`
  ).bind(key, reset, t).first();
  return { count: row?.count ?? 1, resetAt: row?.reset_at ?? reset };
}
__name(bump, "bump");
function tooMany(resetAt) {
  const retryAfter = Math.max(1, Math.ceil((resetAt - now()) / 1e3));
  return new HttpError(429, "rate_limited", `\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7 ${retryAfter} \u79D2\u540E\u518D\u8BD5`, { retryAfter });
}
__name(tooMany, "tooMany");
async function limitD1(env, rule, ip) {
  const { count, resetAt } = await bump(env, `${rule.bucket}:${ipBucket(ip)}`, rule.windowSec);
  if (count > rule.limit) throw tooMany(resetAt);
}
__name(limitD1, "limitD1");
async function peekD1(env, rule, ip) {
  const row = await env.DB.prepare("SELECT count, reset_at FROM rate_limits WHERE key = ?1").bind(`${rule.bucket}:${ipBucket(ip)}`).first();
  if (row && row.reset_at > now() && row.count >= rule.limit) throw tooMany(row.reset_at);
}
__name(peekD1, "peekD1");
async function hitD1(env, rule, ip) {
  await bump(env, `${rule.bucket}:${ipBucket(ip)}`, rule.windowSec);
}
__name(hitD1, "hitD1");
async function clearD1(env, rule, ip) {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?1").bind(`${rule.bucket}:${ipBucket(ip)}`).run();
}
__name(clearD1, "clearD1");
var mem = /* @__PURE__ */ new Map();
function limitMem(rule, ip) {
  const t = now();
  if (mem.size > 1e4) {
    for (const [k, v] of mem) if (v.resetAt <= t) mem.delete(k);
    if (mem.size > 1e4) mem.clear();
  }
  const key = `${rule.bucket}:${ipBucket(ip)}`;
  const cur = mem.get(key);
  if (!cur || cur.resetAt <= t) {
    mem.set(key, { count: 1, resetAt: t + rule.windowSec * 1e3 });
    return;
  }
  cur.count++;
  if (cur.count > rule.limit) throw tooMany(cur.resetAt);
}
__name(limitMem, "limitMem");

// src/session.ts
var ADMIN_COOKIE = "__Host-tm_admin";
var HUMAN_COOKIE = "__Host-tm_human";
var ADMIN_TTL_SEC = 12 * 60 * 60;
var HUMAN_TTL_SEC = 30 * 60;
function configErrors(env) {
  const errs = [];
  if (!env.ADMIN_PASSWORD) errs.push("\u672A\u8BBE\u7F6E ADMIN_PASSWORD\uFF08wrangler secret put ADMIN_PASSWORD\uFF09");
  else if (env.ADMIN_PASSWORD.length < 8) errs.push("ADMIN_PASSWORD \u592A\u77ED\uFF0C\u81F3\u5C11 8 \u4F4D");
  if (!env.SESSION_SECRET) errs.push("\u672A\u8BBE\u7F6E SESSION_SECRET\uFF08wrangler secret put SESSION_SECRET\uFF09");
  else if (env.SESSION_SECRET.length < 32) errs.push("SESSION_SECRET \u592A\u77ED\uFF0C\u81F3\u5C11 32 \u4F4D\u968F\u673A\u5B57\u7B26");
  return errs;
}
__name(configErrors, "configErrors");
function requireSecret(env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HttpError(503, "not_configured", "\u670D\u52A1\u7AEF\u672A\u6B63\u786E\u914D\u7F6E SESSION_SECRET");
  }
  return env.SESSION_SECRET;
}
__name(requireSecret, "requireSecret");
async function sign(secret, purpose, binding, ttlSec) {
  const payload = `${now() + ttlSec * 1e3}.${randomId(12)}`;
  const sig = await hmac(secret, `${purpose}|${binding}|${payload}`);
  return `${payload}.${sig}`;
}
__name(sign, "sign");
async function verify(secret, purpose, binding, token) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  const expN = Number(exp);
  if (!Number.isFinite(expN) || expN < now()) return false;
  const expect = await hmac(secret, `${purpose}|${binding}|${exp}.${nonce}`);
  return safeEqual(expect, sig);
}
__name(verify, "verify");
async function passwordBinding(env) {
  return toHex(await sha256(`pw:${env.ADMIN_PASSWORD ?? ""}`)).slice(0, 32);
}
__name(passwordBinding, "passwordBinding");
async function checkPassword(env, input) {
  if (!env.ADMIN_PASSWORD || typeof input !== "string" || input.length > 512) return false;
  return safeEqual(input, env.ADMIN_PASSWORD);
}
__name(checkPassword, "checkPassword");
async function createAdminCookie(env) {
  const secret = requireSecret(env);
  const token = await sign(secret, "admin", await passwordBinding(env), ADMIN_TTL_SEC);
  return serializeCookie(ADMIN_COOKIE, token, { maxAge: ADMIN_TTL_SEC, sameSite: "Strict" });
}
__name(createAdminCookie, "createAdminCookie");
function clearAdminCookie() {
  return serializeCookie(ADMIN_COOKIE, "", { maxAge: 0, sameSite: "Strict" });
}
__name(clearAdminCookie, "clearAdminCookie");
async function isAdmin(env, req) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.ADMIN_PASSWORD) return false;
  const token = parseCookies(req)[ADMIN_COOKIE];
  return verify(env.SESSION_SECRET, "admin", await passwordBinding(env), token);
}
__name(isAdmin, "isAdmin");
async function requireAdmin(env, req) {
  if (!await isAdmin(env, req)) throw new HttpError(401, "unauthorized", "\u672A\u767B\u5F55\u6216\u4F1A\u8BDD\u5DF2\u8FC7\u671F");
}
__name(requireAdmin, "requireAdmin");
async function createHumanCookie(env) {
  const secret = requireSecret(env);
  const token = await sign(secret, "human", "", HUMAN_TTL_SEC);
  return serializeCookie(HUMAN_COOKIE, token, { maxAge: HUMAN_TTL_SEC, sameSite: "Lax" });
}
__name(createHumanCookie, "createHumanCookie");
async function hasHumanPass(env, req) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return false;
  return verify(env.SESSION_SECRET, "human", "", parseCookies(req)[HUMAN_COOKIE]);
}
__name(hasHumanPass, "hasHumanPass");
function humanPassExpiry(req) {
  const t = parseCookies(req)[HUMAN_COOKIE];
  const exp = t ? Number(t.split(".")[0]) : 0;
  return Number.isFinite(exp) ? exp : 0;
}
__name(humanPassExpiry, "humanPassExpiry");

// src/admin.ts
var MAX_BG_BYTES = 1024 * 1024;
var MAX_BG_SIDE = 1920;
function webpInfo(b) {
  if (b.length < 30) return null;
  const tag = /* @__PURE__ */ __name((o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]), "tag");
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") return null;
  const riffSize = b[4] | b[5] << 8 | b[6] << 16 | b[7] << 24;
  if (riffSize + 8 > b.length + 1 || riffSize < 12) return null;
  const chunk = tag(12);
  if (chunk === "VP8X") {
    const w = 1 + (b[24] | b[25] << 8 | b[26] << 16);
    const h = 1 + (b[27] | b[28] << 8 | b[29] << 16);
    return { width: w, height: h };
  }
  if (chunk === "VP8 ") {
    if (b[23] !== 157 || b[24] !== 1 || b[25] !== 42) return null;
    return { width: (b[26] | b[27] << 8) & 16383, height: (b[28] | b[29] << 8) & 16383 };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 47) return null;
    const bits = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24;
    return { width: (bits & 16383) + 1, height: (bits >>> 14 & 16383) + 1 };
  }
  return null;
}
__name(webpInfo, "webpInfo");
async function adminState(env) {
  const settings = await loadSettings(env);
  const ts = turnstileState(env, settings);
  const domains = await listDomains(env);
  const stats = await env.DB.prepare(
    "SELECT COUNT(*) AS messages, COUNT(DISTINCT address) AS addresses, COALESCE(SUM(size),0) AS bytes FROM messages WHERE expires_at > ?1"
  ).bind(now()).first();
  const bg = await env.DB.prepare("SELECT size, updated_at FROM assets WHERE name = 'background'").first();
  const errors = [...configErrors(env)];
  if (ts.error) errors.push(ts.error);
  if (!domains.some((d) => d.enabled)) errors.push("\u8FD8\u6CA1\u6709\u542F\u7528\u4EFB\u4F55\u57DF\u540D\uFF0C\u524D\u53F0\u65E0\u6CD5\u751F\u6210\u5730\u5740\u3002");
  return {
    ok: true,
    settings: { ...settings, turnstileSecretConfigured: !!env.TURNSTILE_SECRET_KEY },
    turnstile: { active: ts.active, error: ts.error },
    domains: domains.map((d) => ({ id: d.id, domain: d.domain, enabled: !!d.enabled, isDefault: !!d.is_default, createdAt: d.created_at })),
    stats: stats ?? { messages: 0, addresses: 0, bytes: 0 },
    background: settings.bgVersion && bg ? { url: `/background.webp?v=${settings.bgVersion}`, size: bg.size, updatedAt: bg.updated_at } : null,
    limits: LIMITS,
    errors
  };
}
__name(adminState, "adminState");
async function handleAdminApi(req, env, url) {
  const ip = clientIp(req);
  const path = url.pathname.replace(/\/+$/, "");
  const method = req.method;
  if (method !== "GET") assertSameOrigin(req);
  if (path === "/admin/api/login" && method === "POST") {
    const errs = configErrors(env);
    if (errs.length) throw new HttpError(503, "not_configured", errs.join("\uFF1B"));
    await peekD1(env, RULES.login, ip);
    const body = await readJson(req, 2048);
    if (!await checkPassword(env, body.password)) {
      await hitD1(env, RULES.login, ip);
      await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      throw new HttpError(401, "bad_password", "\u5BC6\u7801\u9519\u8BEF");
    }
    await clearD1(env, RULES.login, ip);
    return json({ ok: true }, { headers: { "set-cookie": await createAdminCookie(env) } });
  }
  if (path === "/admin/api/logout" && method === "POST") {
    return json({ ok: true }, { headers: { "set-cookie": clearAdminCookie() } });
  }
  if (path === "/admin/api/session" && method === "GET") {
    return json({ ok: true, loggedIn: await isAdmin(env, req), configErrors: configErrors(env) });
  }
  await requireAdmin(env, req);
  if (method !== "GET") await limitD1(env, RULES.admin, ip);
  if (path === "/admin/api/state" && method === "GET") {
    return json(await adminState(env));
  }
  if (path === "/admin/api/settings" && method === "PUT") {
    const patch = parseSettingsPatch(await readJson(req));
    await saveSettings(env, patch);
    return json(await adminState(env));
  }
  if (path === "/admin/api/domains" && method === "POST") {
    const body = await readJson(req);
    const domain = normalizeDomain(body.domain);
    const exists = await env.DB.prepare("SELECT id FROM domains WHERE domain = ?1").bind(domain).first();
    if (exists) throw new HttpError(409, "domain_exists", "\u8BE5\u57DF\u540D\u5DF2\u5B58\u5728");
    const hasDefault = await env.DB.prepare("SELECT id FROM domains WHERE is_default = 1").first();
    await env.DB.prepare("INSERT INTO domains (domain, enabled, is_default, created_at) VALUES (?1, 1, ?2, ?3)").bind(domain, hasDefault ? 0 : 1, now()).run();
    return json(await adminState(env));
  }
  const dm = path.match(/^\/admin\/api\/domains\/(\d+)$/);
  if (dm) {
    const id = Number(dm[1]);
    const row = await env.DB.prepare("SELECT id, is_default FROM domains WHERE id = ?1").bind(id).first();
    if (!row) throw new HttpError(404, "not_found", "\u57DF\u540D\u4E0D\u5B58\u5728");
    if (method === "PATCH") {
      const body = await readJson(req);
      const stmts = [];
      if (body.isDefault === true) {
        stmts.push(env.DB.prepare("UPDATE domains SET is_default = 0 WHERE is_default = 1"));
        stmts.push(env.DB.prepare("UPDATE domains SET is_default = 1, enabled = 1 WHERE id = ?1").bind(id));
      }
      if (typeof body.enabled === "boolean") {
        if (!body.enabled && row.is_default) {
          throw new HttpError(400, "default_domain", "\u9ED8\u8BA4\u57DF\u540D\u4E0D\u80FD\u505C\u7528\uFF0C\u8BF7\u5148\u628A\u5176\u4ED6\u57DF\u540D\u8BBE\u4E3A\u9ED8\u8BA4");
        }
        stmts.push(env.DB.prepare("UPDATE domains SET enabled = ?2 WHERE id = ?1").bind(id, body.enabled ? 1 : 0));
      }
      if (stmts.length) await env.DB.batch(stmts);
      return json(await adminState(env));
    }
    if (method === "DELETE") {
      const stmts = [env.DB.prepare("DELETE FROM domains WHERE id = ?1").bind(id)];
      if (row.is_default) {
        stmts.push(
          env.DB.prepare(
            "UPDATE domains SET is_default = 1 WHERE id = (SELECT id FROM domains WHERE enabled = 1 ORDER BY id LIMIT 1)"
          )
        );
      }
      await env.DB.batch(stmts);
      return json(await adminState(env));
    }
  }
  if (path === "/admin/api/background" && method === "PUT") {
    const declared = Number(req.headers.get("content-length") || "0");
    if (declared > MAX_BG_BYTES) throw new HttpError(413, "too_large", "\u56FE\u7247\u8D85\u8FC7 1MB\uFF0C\u8BF7\u538B\u7F29\u540E\u518D\u4E0A\u4F20");
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length === 0) throw new HttpError(400, "empty", "\u6CA1\u6709\u6536\u5230\u56FE\u7247\u6570\u636E");
    if (buf.length > MAX_BG_BYTES) throw new HttpError(413, "too_large", "\u56FE\u7247\u8D85\u8FC7 1MB\uFF0C\u8BF7\u538B\u7F29\u540E\u518D\u4E0A\u4F20");
    const info = webpInfo(buf);
    if (!info) throw new HttpError(415, "not_webp", "\u6587\u4EF6\u5934\u6821\u9A8C\u5931\u8D25\uFF1A\u53EA\u63A5\u53D7 WebP \u56FE\u7247");
    if (Math.max(info.width, info.height) > MAX_BG_SIDE) {
      throw new HttpError(400, "too_big_dimension", `\u56FE\u7247\u6700\u957F\u8FB9\u8D85\u8FC7 ${MAX_BG_SIDE}px`);
    }
    const etag = toHex(await sha256(buf)).slice(0, 20);
    const ts = now();
    const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO assets (name, mime, data, size, etag, updated_at) VALUES ('background', 'image/webp', ?1, ?2, ?3, ?4)
         ON CONFLICT(name) DO UPDATE SET mime = excluded.mime, data = excluded.data, size = excluded.size, etag = excluded.etag, updated_at = excluded.updated_at`
      ).bind(data, buf.length, etag, ts),
      env.DB.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES ('bg_version', ?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).bind(etag, ts)
    ]);
    return json(await adminState(env));
  }
  if (path === "/admin/api/background" && method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM assets WHERE name = 'background'"),
      env.DB.prepare("DELETE FROM settings WHERE key = 'bg_version'")
    ]);
    return json(await adminState(env));
  }
  if (path === "/admin/api/cleanup" && method === "POST") {
    await cleanup(env);
    return json(await adminState(env));
  }
  throw new HttpError(404, "not_found", "\u63A5\u53E3\u4E0D\u5B58\u5728");
}
__name(handleAdminApi, "handleAdminApi");
async function serveBackground(req, env, url) {
  const meta = await env.DB.prepare("SELECT etag, size FROM assets WHERE name = 'background'").first();
  if (!meta) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const etag = `"${meta.etag}"`;
  const versioned = url.searchParams.get("v") === meta.etag;
  const headers = {
    etag,
    "cache-control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
    "content-type": "image/webp",
    "x-content-type-options": "nosniff"
  };
  const inm = req.headers.get("if-none-match");
  if (inm && inm.split(",").map((s) => s.trim().replace(/^W\//, "")).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  const row = await env.DB.prepare("SELECT data FROM assets WHERE name = 'background'").first();
  if (!row?.data) return new Response("Not found", { status: 404 });
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data);
  headers["content-length"] = String(bytes.length);
  return new Response(req.method === "HEAD" ? null : bytes, { headers });
}
__name(serveBackground, "serveBackground");

// src/sanitize.ts
var DROP_WITH_CONTENT = [
  "script",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "svg",
  "math",
  "template",
  "portal",
  "audio",
  "video",
  "source",
  "track",
  "canvas",
  "title",
  "button",
  "select",
  "textarea",
  "input",
  "option",
  "datalist",
  "dialog"
];
var DROP_KEEP_CONTENT = ["form", "html", "head", "body", "noscript", "link", "meta", "base", "fieldset"];
var URL_ATTRS = /* @__PURE__ */ new Set(["href", "src", "action", "background", "poster", "xlink:href", "cite", "longdesc", "lowsrc", "dynsrc", "usemap", "formaction", "data"]);
var DROP_ATTRS = /* @__PURE__ */ new Set(["srcdoc", "ping", "formaction", "http-equiv", "autofocus", "contenteditable", "draggable", "is", "nonce", "integrity"]);
function isDangerousUrl(v) {
  const s = v.replace(/[\u0000-\u0020\u007f-\u009f]/g, "").toLowerCase();
  return /^(javascript|vbscript|livescript|mocha|file|blob|filesystem):/.test(s) || s.startsWith("data:") && !/^data:image\/(png|gif|jpe?g|webp|bmp);/.test(s);
}
__name(isDangerousUrl, "isDangerousUrl");
function isRemote(v) {
  const s = v.trim().toLowerCase();
  return s.startsWith("http:") || s.startsWith("https:") || s.startsWith("//");
}
__name(isRemote, "isRemote");
function sanitizeStyle(v, allowRemote) {
  let s = v.replace(/expression\s*\(/gi, "").replace(/(java|vb)script\s*:/gi, "").replace(/-moz-binding/gi, "").replace(/behavior\s*:/gi, "");
  if (!allowRemote) s = s.replace(/url\s*\(\s*(['"]?)\s*(https?:|\/\/)[^)]*\)/gi, "none");
  return s;
}
__name(sanitizeStyle, "sanitizeStyle");
async function sanitizeHtml(input, allowRemote) {
  let blocked = 0;
  const rw = new HTMLRewriter();
  for (const tag of DROP_WITH_CONTENT) rw.on(tag, { element: /* @__PURE__ */ __name((el) => {
    el.remove();
  }, "element") });
  for (const tag of DROP_KEEP_CONTENT) rw.on(tag, { element: /* @__PURE__ */ __name((el) => {
    el.removeAndKeepContent();
  }, "element") });
  rw.on("style", {
    // remote @import is blocked by CSP anyway; strip it to avoid noise
    text: /* @__PURE__ */ __name((t) => {
      if (/@import|expression\s*\(|javascript:/i.test(t.text)) {
        t.replace(t.text.replace(/@import[^;]*;?/gi, "").replace(/expression\s*\(/gi, "").replace(/javascript:/gi, ""), { html: false });
      }
    }, "text")
  });
  rw.on("*", {
    element(el) {
      const names = [];
      for (const [name] of el.attributes) names.push(name);
      for (const name of names) {
        const n = name.toLowerCase();
        const v = el.getAttribute(name) ?? "";
        if (n.startsWith("on") || DROP_ATTRS.has(n)) {
          el.removeAttribute(name);
          continue;
        }
        if (URL_ATTRS.has(n) && isDangerousUrl(v)) {
          el.removeAttribute(name);
          continue;
        }
        if (n === "style") {
          el.setAttribute(name, sanitizeStyle(v, allowRemote));
          continue;
        }
        if (!allowRemote && (n === "background" || n === "poster") && isRemote(v)) {
          el.removeAttribute(name);
          blocked++;
        }
      }
    }
  });
  rw.on("img", {
    element(el) {
      const src = el.getAttribute("src") ?? "";
      el.removeAttribute("srcset");
      if (!allowRemote && isRemote(src)) {
        el.setAttribute("data-tm-blocked", "1");
        el.removeAttribute("src");
        if (!el.getAttribute("alt")) el.setAttribute("alt", "[\u8FDC\u7A0B\u56FE\u7247\u5DF2\u62E6\u622A]");
        blocked++;
      }
      el.setAttribute("loading", "lazy");
      el.setAttribute("referrerpolicy", "no-referrer");
    }
  });
  rw.on("a", {
    element(el) {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer nofollow");
    }
  });
  const html2 = await rw.transform(new Response(input, { headers: { "content-type": "text/html; charset=utf-8" } })).text();
  return { html: html2, blockedImages: blocked };
}
__name(sanitizeHtml, "sanitizeHtml");
function emailDocument(body) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank">
<style>
html,body{margin:0;padding:0;background:#fff;color:#111;}
body{padding:14px;font:14px/1.6 -apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere;word-break:break-word;}
img{max-width:100%;height:auto;}
img[data-tm-blocked]{display:inline-block;min-width:24px;min-height:16px;background:#eef6f0;outline:1px dashed #16a34a;color:#4b5563;font-size:12px;}
table{max-width:100%;}
pre{white-space:pre-wrap;}
</style></head><body>${body}</body></html>`;
}
__name(emailDocument, "emailDocument");
function emailCsp(allowRemote) {
  return [
    "default-src 'none'",
    `img-src data:${allowRemote ? " https: http:" : ""}`,
    "style-src 'unsafe-inline'",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
    "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  ].join("; ");
}
__name(emailCsp, "emailCsp");

// src/turnstile.ts
var VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
async function verifyTurnstile(env, token, ip, expectedHost) {
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new HttpError(403, "turnstile_required", "\u8BF7\u5148\u5B8C\u6210\u4EBA\u673A\u9A8C\u8BC1");
  }
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET_KEY ?? "");
  body.append("response", token);
  if (ip && ip !== "0.0.0.0") body.append("remoteip", ip);
  body.append("idempotency_key", crypto.randomUUID());
  let data;
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body });
    data = await res.json();
  } catch (e) {
    console.error("turnstile siteverify failed", e);
    throw new HttpError(502, "turnstile_unavailable", "\u4EBA\u673A\u9A8C\u8BC1\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
  }
  if (!data.success) {
    throw new HttpError(403, "turnstile_failed", "\u4EBA\u673A\u9A8C\u8BC1\u672A\u901A\u8FC7\uFF0C\u8BF7\u91CD\u8BD5", { codes: data["error-codes"] ?? [] });
  }
  if (data.hostname && data.hostname !== expectedHost && data.hostname !== "example.com") {
    throw new HttpError(403, "turnstile_failed", "\u4EBA\u673A\u9A8C\u8BC1\u57DF\u540D\u4E0D\u5339\u914D");
  }
}
__name(verifyTurnstile, "verifyTurnstile");

// src/api.ts
async function publicConfig(env, req, s) {
  const settings = s ?? await loadSettings(env);
  const { domains, defaultDomain } = await enabledDomains(env);
  const ts = turnstileState(env, settings);
  const human = ts.active && await hasHumanPass(env, req);
  return {
    siteName: settings.siteName,
    siteSubtitle: settings.siteSubtitle,
    domains,
    defaultDomain,
    customPrefix: settings.customPrefixEnabled,
    turnstile: { active: ts.active, siteKey: ts.active ? settings.turnstileSiteKey : "" },
    humanUntil: human ? humanPassExpiry(req) : 0,
    retentionHours: settings.retentionHours,
    maxPerAddress: settings.maxPerAddress,
    maxMessageKB: settings.maxMessageKB,
    background: settings.bgVersion ? { url: `/background.webp?v=${settings.bgVersion}`, opacity: settings.bgOpacity } : null
  };
}
__name(publicConfig, "publicConfig");
function parseAttachments(s) {
  try {
    const v = JSON.parse(s || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
__name(parseAttachments, "parseAttachments");
function countRemoteImages(html2) {
  if (!html2) return 0;
  const m = html2.match(/<img\b[^>]*\bsrc\s*=\s*["']?\s*(?:https?:)?\/\//gi);
  const bg = html2.match(/url\(\s*["']?\s*(?:https?:)?\/\//gi);
  return (m?.length ?? 0) + (bg?.length ?? 0);
}
__name(countRemoteImages, "countRemoteImages");
function detail(r) {
  return {
    id: r.id,
    address: r.address,
    from: { name: r.from_name, address: r.from_addr },
    envelopeFrom: r.envelope_from,
    subject: r.subject,
    code: r.code,
    text: r.text_body,
    hasHtml: !!r.html_body,
    remoteImages: countRemoteImages(r.html_body),
    attachments: parseAttachments(r.attachments),
    size: r.size,
    receivedAt: r.received_at,
    expiresAt: r.expires_at
  };
}
__name(detail, "detail");
var DETAIL_COLS = "id, address, envelope_from, from_addr, from_name, subject, text_body, html_body, code, attachments, size, received_at, expires_at";
async function handleApi(req, env, url) {
  const ip = clientIp(req);
  const path = url.pathname;
  const method = req.method;
  if (path === "/api/config" && method === "GET") {
    limitMem(RULES.read, ip);
    return json({ ok: true, ...await publicConfig(env, req) });
  }
  if (path === "/api/address" && method === "POST") {
    assertSameOrigin(req);
    await limitD1(env, RULES.generate, ip);
    const body = await readJson(req);
    const settings = await loadSettings(env);
    const { domains, defaultDomain } = await enabledDomains(env);
    if (!defaultDomain) throw new HttpError(503, "no_domain", "\u6682\u65E0\u53EF\u7528\u57DF\u540D\uFF0C\u8BF7\u8054\u7CFB\u7AD9\u957F");
    let domain = defaultDomain;
    if (body.domain) {
      domain = normalizeDomain(body.domain);
      if (!domains.includes(domain)) throw new HttpError(400, "domain_unavailable", "\u8BE5\u57DF\u540D\u4E0D\u53EF\u7528");
    }
    let local;
    if (body.prefix !== void 0 && body.prefix !== null && body.prefix !== "") {
      if (!settings.customPrefixEnabled) {
        throw new HttpError(403, "custom_prefix_disabled", "\u81EA\u5B9A\u4E49\u524D\u7F00\u5DF2\u5173\u95ED\uFF0C\u53EA\u80FD\u4F7F\u7528\u968F\u673A\u5730\u5740");
      }
      local = validateCustomPrefix(body.prefix);
    } else {
      local = randomPrefix();
    }
    const headers = new Headers();
    let humanUntil = 0;
    const ts = turnstileState(env, settings);
    if (ts.active) {
      if (await hasHumanPass(env, req)) {
        humanUntil = humanPassExpiry(req);
      } else {
        await limitD1(env, RULES.turnstile, ip);
        await verifyTurnstile(env, body.token, ip, url.hostname);
        headers.append("set-cookie", await createHumanCookie(env));
        humanUntil = now() + HUMAN_TTL_SEC * 1e3;
      }
    }
    return json({ ok: true, address: `${local}@${domain}`, custom: !!body.prefix, humanUntil }, { headers });
  }
  const m = path.match(/^\/api\/mailbox\/([^/]+)(?:\/([^/]+))?(?:\/(html))?\/?$/);
  if (m) {
    const address = normalizeAddress(m[1]);
    const sub = m[2];
    const isHtml = m[3] === "html";
    const t = now();
    if (!sub && method === "GET") {
      limitMem(RULES.read, ip);
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
      const { results } = await env.DB.prepare(
        `SELECT id, from_addr, from_name, subject, code, substr(text_body, 1, 160) AS preview, size,
                (html_body <> '') AS has_html, attachments, received_at, expires_at
         FROM messages WHERE address = ?1 AND expires_at > ?2 ORDER BY received_at DESC, id DESC LIMIT ?3`
      ).bind(address, t, limit).all();
      return json({
        ok: true,
        address,
        count: results.length,
        messages: results.map((r) => ({
          id: r.id,
          from: { name: r.from_name, address: r.from_addr },
          subject: r.subject,
          code: r.code,
          preview: String(r.preview ?? "").replace(/\s+/g, " ").trim(),
          size: r.size,
          hasHtml: !!r.has_html,
          attachmentCount: parseAttachments(String(r.attachments ?? "")).length,
          receivedAt: r.received_at,
          expiresAt: r.expires_at
        }))
      });
    }
    if (!sub && method === "DELETE") {
      assertSameOrigin(req);
      await limitD1(env, RULES.clear, ip);
      const r = await env.DB.prepare("DELETE FROM messages WHERE address = ?1").bind(address).run();
      return json({ ok: true, deleted: r.meta.changes ?? 0 });
    }
    if (sub === "latest" && method === "GET" && !isHtml) {
      limitMem(RULES.read, ip);
      const since = Number(url.searchParams.get("since")) || 0;
      const row = await env.DB.prepare(
        `SELECT ${DETAIL_COLS} FROM messages WHERE address = ?1 AND expires_at > ?2 AND received_at > ?3
         ORDER BY received_at DESC, id DESC LIMIT 1`
      ).bind(address, t, since).first();
      return json({ ok: true, address, message: row ? detail(row) : null });
    }
    if (sub && /^[0-9a-f]{32}$/.test(sub)) {
      if (method === "GET") {
        limitMem(isHtml ? RULES.html : RULES.read, ip);
        const row = await env.DB.prepare(`SELECT ${DETAIL_COLS} FROM messages WHERE id = ?1 AND address = ?2 AND expires_at > ?3`).bind(sub, address, t).first();
        if (!row) throw new HttpError(404, "not_found", "\u90AE\u4EF6\u4E0D\u5B58\u5728\u6216\u5DF2\u8FC7\u671F");
        if (!isHtml) return json({ ok: true, message: detail(row) });
        const allowRemote = url.searchParams.get("remote") === "1";
        const body = row.html_body ? (await sanitizeHtml(row.html_body, allowRemote)).html : `<pre>${escapeHtml2(row.text_body)}</pre>`;
        return new Response(emailDocument(body), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": emailCsp(allowRemote),
            "x-frame-options": "SAMEORIGIN",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
            "cache-control": "private, max-age=300",
            "x-robots-tag": "noindex, nofollow"
          }
        });
      }
      if (method === "DELETE" && !isHtml) {
        assertSameOrigin(req);
        limitMem(RULES.read, ip);
        await env.DB.prepare("DELETE FROM messages WHERE id = ?1 AND address = ?2").bind(sub, address).run();
        return json({ ok: true });
      }
    }
  }
  throw new HttpError(404, "not_found", "\u63A5\u53E3\u4E0D\u5B58\u5728");
}
__name(handleApi, "handleApi");

// src/generated/client-assets.ts
var ASSET_VERSION = "b16e5319165d";
var APP_JS = `/* tmail front-end \u2014 no framework, no external deps. */
(function () {
  "use strict";

  var CFG = JSON.parse(document.getElementById("tm-config").textContent);
  var LS_ADDR = "tm-address";
  var POLL_MS = 10000;

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    addr: $("addr"), copy: $("btn-copy"), domain: $("domain"), random: $("btn-random"),
    prefix: $("prefix"), prefixSuffix: $("prefix-suffix"), custom: $("btn-custom"),
    refresh: $("btn-refresh"), refreshInbox: $("btn-refresh-inbox"), clear: $("btn-clear"), inbox: $("inbox"), empty: $("empty"),
    count: $("count"), status: $("status"), notice: $("notice"), toast: $("toast"),
    sidebar: $("sidebar"), sidebarToggle: $("sidebar-toggle"), tsBox: $("ts-box"), tsWidget: $("ts-widget"),
    theme: $("theme-toggle"),
  };

  var state = {
    address: null,
    messages: [],
    known: {},
    openId: null,
    loading: false,
    humanUntil: CFG.humanUntil || 0,
    pending: null,
    tsWidgetId: null,
    tsToken: null,
    timer: null,
    unread: 0,
  };

  // ------------------------------------------------------------ utils
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (children || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  var toastTimer;
  function toast(msg, isErr) {
    els.toast.textContent = msg;
    els.toast.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.className = "toast"; }, 2600);
  }

  function setStatus(msg, isErr) {
    els.status.textContent = msg;
    els.status.className = "status" + (isErr ? " err" : "");
  }

  function fmtSize(n) {
    if (!n && n !== 0) return "";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function fmtTime(ms) {
    var d = new Date(ms), t = new Date();
    var hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
    if (d.toDateString() === t.toDateString()) return hm;
    return (d.getMonth() + 1) + "-" + d.getDate() + " " + hm;
  }
  function fmtFull(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function copyText(text, label) {
    function ok() { toast((label || "\u5185\u5BB9") + "\u5DF2\u590D\u5236"); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
    function fallback() {
      var ta = el("textarea", { style: "position:fixed;left:-9999px;top:0", readonly: true });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { toast("\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9", true); }
      document.body.removeChild(ta);
    }
  }

  function api(method, path, body) {
    var opts = { method: method, headers: { accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: "bad_response", message: "\u670D\u52A1\u5668\u54CD\u5E94\u5F02\u5E38" }; })
        .then(function (data) {
          if (!res.ok || data.ok === false) {
            var err = new Error(data.message || ("HTTP " + res.status));
            err.code = data.error; err.status = res.status;
            throw err;
          }
          return data;
        });
    });
  }

  function mailboxPath(addr) { return "/api/mailbox/" + encodeURIComponent(addr); }

  // ------------------------------------------------------------ theme
  var THEMES = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "\u8DDF\u968F\u7CFB\u7EDF", light: "\u6D45\u8272", dark: "\u6DF1\u8272" };
  var THEME_ICON = { auto: "\u25D0", light: "\u2600", dark: "\u263E" };
  function currentTheme() { try { return localStorage.getItem("tm-theme") || "auto"; } catch (e) { return "auto"; } }
  function applyTheme(t) {
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    try { if (t === "auto") localStorage.removeItem("tm-theme"); else localStorage.setItem("tm-theme", t); } catch (e) {}
    els.theme.textContent = THEME_ICON[t];
    els.theme.title = "\u4E3B\u9898\uFF1A" + THEME_LABEL[t] + "\uFF08\u70B9\u51FB\u5207\u6362\uFF09";
  }
  els.theme.addEventListener("click", function () {
    var t = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    applyTheme(t);
    toast("\u4E3B\u9898\uFF1A" + THEME_LABEL[t]);
  });
  applyTheme(currentTheme());

  // ------------------------------------------------------------ mobile sidebar
  els.sidebarToggle.addEventListener("click", function () { setSidebar(!els.sidebar.classList.contains("open")); });
  function setSidebar(open) {
    els.sidebar.classList.toggle("open", open);
    els.sidebarToggle.setAttribute("aria-expanded", open ? "true" : "false");
    els.sidebarToggle.textContent = open ? "\u6536\u8D77 \u25B4" : "\u66F4\u591A \u25BE";
  }

  // ------------------------------------------------------------ domains
  function fillDomains() {
    els.domain.innerHTML = "";
    CFG.domains.forEach(function (d) {
      els.domain.appendChild(el("option", { value: d, text: "@" + d }));
    });
    if (!CFG.domains.length) {
      els.domain.appendChild(el("option", { value: "", text: "\uFF08\u6682\u65E0\u53EF\u7528\u57DF\u540D\uFF09" }));
      els.domain.disabled = true;
      [els.random, els.custom, els.copy].forEach(function (b) { if (b) b.disabled = true; });
      showNotice("\u7AD9\u70B9\u6682\u672A\u914D\u7F6E\u53EF\u7528\u57DF\u540D\uFF0C\u6682\u65F6\u65E0\u6CD5\u751F\u6210\u90AE\u7BB1\u5730\u5740\u3002");
    }
  }
  function selectedDomain() { return els.domain.value || CFG.defaultDomain; }
  function updateSuffix() { if (els.prefixSuffix) els.prefixSuffix.textContent = "@" + (selectedDomain() || ""); }

  function showNotice(msg) {
    els.notice.textContent = msg;
    els.notice.hidden = !msg;
  }

  // ------------------------------------------------------------ Turnstile
  function needHuman() { return CFG.turnstile.active && Date.now() > state.humanUntil - 5000; }

  function whenTurnstile(cb, tries) {
    tries = tries || 0;
    if (window.turnstile && window.turnstile.render) return cb();
    if (tries > 100) { toast("\u4EBA\u673A\u9A8C\u8BC1\u7EC4\u4EF6\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u5237\u65B0\u9875\u9762", true); return; }
    setTimeout(function () { whenTurnstile(cb, tries + 1); }, 100);
  }

  function showTurnstile() {
    if (!els.tsBox) return;
    els.tsBox.hidden = false;
    setSidebar(true);
    whenTurnstile(function () {
      if (state.tsWidgetId !== null) { try { window.turnstile.reset(state.tsWidgetId); } catch (e) {} return; }
      var w = els.tsWidget.clientWidth || els.sidebar.clientWidth;
      state.tsWidgetId = window.turnstile.render(els.tsWidget, {
        sitekey: CFG.turnstile.siteKey,
        theme: "auto",
        size: w >= 300 ? "flexible" : "compact",
        language: "zh-cn",
        callback: function (token) {
          state.tsToken = token;
          if (state.pending) { var a = state.pending; state.pending = null; a(); }
        },
        "expired-callback": function () { state.tsToken = null; },
        "error-callback": function () { state.tsToken = null; toast("\u4EBA\u673A\u9A8C\u8BC1\u51FA\u9519\uFF0C\u8BF7\u91CD\u8BD5", true); },
      });
    });
  }

  function hideTurnstile() { if (els.tsBox) els.tsBox.hidden = true; }

  /** Run an action that may need a Turnstile pass. \`fn(token)\` must return a promise. */
  function protectedAction(fn) {
    if (!needHuman()) return fn(null);
    if (state.tsToken) { var t = state.tsToken; state.tsToken = null; return fn(t); }
    state.pending = function () { var tk = state.tsToken; state.tsToken = null; fn(tk); };
    showTurnstile();
    setStatus("\u8BF7\u5148\u5B8C\u6210\u5DE6\u4FA7\u4EBA\u673A\u9A8C\u8BC1");
    toast("\u8BF7\u5148\u5B8C\u6210\u4EBA\u673A\u9A8C\u8BC1");
    return Promise.resolve();
  }

  // ------------------------------------------------------------ address
  function setAddress(addr) {
    state.address = addr;
    state.messages = [];
    state.known = {};
    state.openId = null;
    els.addr.textContent = addr || "\u2014";
    try { if (addr) localStorage.setItem(LS_ADDR, addr); } catch (e) {}
    if (addr) {
      var dom = addr.split("@")[1];
      if (CFG.domains.indexOf(dom) >= 0) els.domain.value = dom;
      updateSuffix();
    }
    renderInbox();
    loadInbox(true);
  }

  function requestAddress(prefix) {
    return protectedAction(function (token) {
      var body = { domain: selectedDomain() };
      if (prefix) body.prefix = prefix;
      if (token) body.token = token;
      setStatus("\u6B63\u5728\u751F\u6210\u5730\u5740\u2026");
      return api("POST", "/api/address", body).then(function (data) {
        if (data.humanUntil) state.humanUntil = data.humanUntil;
        hideTurnstile();
        setAddress(data.address);
        toast(prefix ? "\u5DF2\u5207\u6362\u5230\u81EA\u5B9A\u4E49\u5730\u5740" : "\u5DF2\u751F\u6210\u65B0\u5730\u5740");
      }).catch(function (e) {
        if (e.code === "turnstile_required" || e.code === "turnstile_failed") {
          state.humanUntil = 0;
          state.pending = function () { var tk = state.tsToken; state.tsToken = null; requestAddress(prefix); void tk; };
          showTurnstile();
        }
        setStatus(e.message, true);
        toast(e.message, true);
      });
    });
  }

  els.random.addEventListener("click", function () { requestAddress(null); });
  els.domain.addEventListener("change", function () { updateSuffix(); requestAddress(null); });
  if (els.custom) {
    var submitCustom = function () {
      var p = (els.prefix.value || "").trim().toLowerCase();
      els.prefix.value = p;
      if (!/^[a-z0-9]{3,30}$/.test(p)) { toast("\u524D\u7F00\u53EA\u80FD\u662F 3-30 \u4F4D\u5C0F\u5199\u5B57\u6BCD\u6216\u6570\u5B57", true); els.prefix.focus(); return; }
      requestAddress(p);
    };
    els.custom.addEventListener("click", submitCustom);
    els.prefix.addEventListener("keydown", function (e) { if (e.key === "Enter") submitCustom(); });
    els.prefix.addEventListener("input", function () {
      var v = els.prefix.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
      if (v !== els.prefix.value) els.prefix.value = v;
    });
  }
  els.copy.addEventListener("click", function () { if (state.address) copyText(state.address, "\u90AE\u7BB1\u5730\u5740"); });

  // ------------------------------------------------------------ inbox
  function loadInbox(manual) {
    if (!state.address || state.loading) return Promise.resolve();
    state.loading = true;
    if (els.refreshInbox) { els.refreshInbox.disabled = true; els.refreshInbox.classList.add("spinning"); }
    if (manual) setStatus("\u6B63\u5728\u5237\u65B0\u2026");
    var addr = state.address;
    return api("GET", mailboxPath(addr) + "?limit=" + CFG.maxPerAddress)
      .then(function (data) {
        if (addr !== state.address) return;
        var fresh = 0;
        var firstLoad = Object.keys(state.known).length === 0 && state.messages.length === 0;
        data.messages.forEach(function (m) {
          if (!state.known[m.id]) { if (!firstLoad) { m._new = true; fresh++; } state.known[m.id] = true; }
        });
        state.messages = data.messages;
        renderInbox();
        setStatus("\u6700\u540E\u5237\u65B0 " + fmtTime(Date.now()).slice(-5) + " \xB7 \u6BCF 10 \u79D2\u81EA\u52A8\u5237\u65B0");
        if (fresh > 0) {
          toast("\u6536\u5230 " + fresh + " \u5C01\u65B0\u90AE\u4EF6");
          if (document.hidden) { state.unread += fresh; document.title = "(" + state.unread + ") " + CFG.siteName; }
        }
      })
      .catch(function (e) { setStatus("\u5237\u65B0\u5931\u8D25\uFF1A" + e.message, true); })
      .then(function () {
        state.loading = false;
        if (els.refreshInbox) { els.refreshInbox.disabled = false; els.refreshInbox.classList.remove("spinning"); }
      });
  }

  function renderInbox() {
    var list = state.messages;
    els.count.textContent = String(list.length);
    els.empty.hidden = list.length > 0;
    // keep the open item's detail node instead of rebuilding it
    var openDetail = state.openId ? els.inbox.querySelector('.mail[data-id="' + state.openId + '"] .mail-detail') : null;
    els.inbox.innerHTML = "";
    var stillOpen = false;
    list.forEach(function (m) {
      var li = renderItem(m);
      if (m.id === state.openId) {
        stillOpen = true;
        li.classList.add("open");
        li.querySelector(".mail-row").setAttribute("aria-expanded", "true");
        if (openDetail) li.appendChild(openDetail); else openMessage(li, m.id);
      }
      els.inbox.appendChild(li);
    });
    if (!stillOpen) state.openId = null;
  }

  function renderItem(m) {
    var from = m.from.name ? m.from.name + " <" + m.from.address + ">" : (m.from.address || "(\u672A\u77E5\u53D1\u4EF6\u4EBA)");
    var tags = [];
    if (m.code) {
      tags.push(el("button", {
        class: "code-badge", type: "button", title: "\u70B9\u51FB\u590D\u5236\u9A8C\u8BC1\u7801",
        onclick: function (e) { e.stopPropagation(); copyText(m.code, "\u9A8C\u8BC1\u7801 " + m.code + " "); },
      }, ["\u9A8C\u8BC1\u7801 " + m.code, el("span", { "aria-hidden": "true", text: "\u29C9" })]));
    }
    if (m.attachmentCount) tags.push(el("span", { class: "tag", text: "\u9644\u4EF6 " + m.attachmentCount }));
    if (m.hasHtml) tags.push(el("span", { class: "tag", text: "HTML" }));

    var row = el("div", {
      class: "mail-row", role: "button", tabindex: "0", "aria-expanded": "false",
      onclick: function () { toggle(li, m.id); },
      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(li, m.id); } },
    }, [
      el("span", { class: "mail-from", text: from }),
      el("span", { class: "mail-time", text: fmtTime(m.receivedAt), title: fmtFull(m.receivedAt) }),
      el("span", { class: "mail-subject", text: m.subject || "(\u65E0\u4E3B\u9898)" }),
      m.preview ? el("span", { class: "mail-preview", text: m.preview }) : null,
      tags.length ? el("span", { class: "mail-tags" }, tags) : null,
    ]);
    var li = el("li", { class: "mail" + (m._new ? " new" : ""), "data-id": m.id }, [row]);
    return li;
  }

  function toggle(li, id) {
    var wasOpen = state.openId === id;
    Array.prototype.forEach.call(els.inbox.querySelectorAll(".mail.open"), function (n) {
      n.classList.remove("open");
      n.querySelector(".mail-row").setAttribute("aria-expanded", "false");
      var d = n.querySelector(".mail-detail"); if (d) d.remove();
    });
    if (wasOpen) { state.openId = null; return; }
    state.openId = id;
    li.classList.add("open");
    li.querySelector(".mail-row").setAttribute("aria-expanded", "true");
    openMessage(li, id);
  }

  function openMessage(li, id) {
    var box = el("div", { class: "mail-detail" }, [el("p", { class: "note", text: "\u52A0\u8F7D\u4E2D\u2026" })]);
    li.appendChild(box);
    api("GET", mailboxPath(state.address) + "/" + id).then(function (data) {
      box.innerHTML = "";
      renderDetail(box, data.message);
    }).catch(function (e) {
      box.innerHTML = "";
      box.appendChild(el("p", { class: "note", text: "\u52A0\u8F7D\u5931\u8D25\uFF1A" + e.message }));
    });
  }

  function highlightText(container, text, code) {
    if (!code) { container.textContent = text; return; }
    var parts = text.split(code);
    parts.forEach(function (p, i) {
      container.appendChild(document.createTextNode(p));
      if (i < parts.length - 1) container.appendChild(el("mark", { class: "code-hl", text: code }));
    });
  }

  function highlightInFrame(doc, code) {
    if (!code || !doc || !doc.body) return;
    var walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) if (n.nodeValue.indexOf(code) >= 0) nodes.push(n);
    nodes.slice(0, 20).forEach(function (node) {
      var parts = node.nodeValue.split(code);
      var frag = doc.createDocumentFragment();
      parts.forEach(function (p, i) {
        frag.appendChild(doc.createTextNode(p));
        if (i < parts.length - 1) {
          var mk = doc.createElement("mark");
          mk.textContent = code;
          mk.setAttribute("style", "background:#fde047;color:#111;font-weight:700;padding:0 2px");
          frag.appendChild(mk);
        }
      });
      node.parentNode.replaceChild(frag, node);
    });
  }

  function renderDetail(box, msg) {
    var from = msg.from.name ? msg.from.name + " <" + msg.from.address + ">" : msg.from.address;
    box.appendChild(el("h3", { class: "detail-subject", text: msg.subject || "(\u65E0\u4E3B\u9898)" }));
    box.appendChild(el("dl", { class: "detail-meta" }, [
      el("dt", { text: "\u53D1\u4EF6\u4EBA" }), el("dd", { text: from || "(\u672A\u77E5)" }),
      el("dt", { text: "\u6536\u4EF6\u4EBA" }), el("dd", { text: msg.address }),
      el("dt", { text: "\u65F6\u95F4" }), el("dd", { text: fmtFull(msg.receivedAt) }),
      el("dt", { text: "\u5927\u5C0F" }), el("dd", { text: fmtSize(msg.size) + " \xB7 " + fmtFull(msg.expiresAt) + " \u8FC7\u671F" }),
    ]));

    if (msg.code) {
      box.appendChild(el("div", { class: "code-box" }, [
        el("span", { class: "label", text: "\u9A8C\u8BC1\u7801" }),
        el("strong", { class: "code-value", text: msg.code }),
        el("button", { class: "btn btn-primary", type: "button", text: "\u590D\u5236\u9A8C\u8BC1\u7801", onclick: function () { copyText(msg.code, "\u9A8C\u8BC1\u7801"); } }),
      ]));
    }

    var view = msg.hasHtml ? "html" : "text";
    var remote = false;
    var bodyWrap = el("div", { class: "detail-body" });

    var tabHtml = el("button", { class: "btn btn-sm", type: "button", text: "HTML", onclick: function () { view = "html"; draw(); } });
    var tabText = el("button", { class: "btn btn-sm", type: "button", text: "\u7EAF\u6587\u672C", onclick: function () { view = "text"; draw(); } });
    var remoteBtn = null;
    if (msg.hasHtml && msg.remoteImages > 0) {
      remoteBtn = el("button", {
        class: "btn btn-sm", type: "button", text: "\u52A0\u8F7D\u8FDC\u7A0B\u56FE\u7247 (" + msg.remoteImages + ")",
        title: "\u8FDC\u7A0B\u56FE\u7247\u53EF\u80FD\u7528\u4E8E\u8FFD\u8E2A\u4F60\u662F\u5426\u6253\u5F00\u4E86\u90AE\u4EF6",
        onclick: function () { remote = true; remoteBtn.disabled = true; remoteBtn.textContent = "\u5DF2\u52A0\u8F7D\u8FDC\u7A0B\u56FE\u7247"; view = "html"; draw(); },
      });
    }
    var delBtn = el("button", {
      class: "btn btn-sm btn-danger", type: "button", text: "\u5220\u9664",
      onclick: function () {
        if (!confirm("\u786E\u5B9A\u5220\u9664\u8FD9\u5C01\u90AE\u4EF6\uFF1F")) return;
        api("DELETE", mailboxPath(state.address) + "/" + msg.id).then(function () {
          state.openId = null;
          state.messages = state.messages.filter(function (m) { return m.id !== msg.id; });
          renderInbox();
          toast("\u5DF2\u5220\u9664");
        }).catch(function (e) { toast(e.message, true); });
      },
    });

    box.appendChild(el("div", { class: "detail-bar" }, [
      msg.hasHtml ? el("span", { class: "tabs" }, [tabHtml, tabText]) : null,
      remoteBtn,
      msg.hasHtml && msg.remoteImages > 0 ? el("span", { class: "remote-hint", text: "\u5DF2\u9ED8\u8BA4\u62E6\u622A\u8FDC\u7A0B\u56FE\u7247" }) : null,
      el("span", { class: "spacer" }),
      delBtn,
    ]));
    box.appendChild(bodyWrap);

    function draw() {
      tabHtml.classList.toggle("active", view === "html");
      tabText.classList.toggle("active", view === "text");
      bodyWrap.innerHTML = "";
      if (view === "html") {
        var frame = el("iframe", {
          sandbox: "allow-same-origin allow-popups allow-popups-to-escape-sandbox",
          referrerpolicy: "no-referrer",
          title: "\u90AE\u4EF6\u5185\u5BB9",
          src: mailboxPath(state.address) + "/" + msg.id + "/html" + (remote ? "?remote=1" : ""),
        });
        frame.addEventListener("load", function () {
          try {
            var doc = frame.contentDocument;
            highlightInFrame(doc, msg.code);
            var fit = function () { frame.style.height = Math.min(Math.max(doc.documentElement.scrollHeight, 160), 20000) + "px"; };
            fit();
            setTimeout(fit, 300);
            setTimeout(fit, 1500);
          } catch (e) { frame.style.height = "600px"; }
        });
        bodyWrap.appendChild(el("div", { class: "frame-wrap" }, [frame]));
      } else {
        var pre = el("pre", { class: "text-body" });
        highlightText(pre, msg.text || "(\u65E0\u7EAF\u6587\u672C\u5185\u5BB9)", msg.code);
        bodyWrap.appendChild(pre);
      }
    }
    draw();

    if (msg.attachments && msg.attachments.length) {
      box.appendChild(el("div", { class: "attachments" }, [
        el("span", { class: "label", text: "\u9644\u4EF6 " + msg.attachments.length + " \u4E2A\uFF08\u4EC5\u663E\u793A\u6587\u4EF6\u540D\u548C\u5927\u5C0F\uFF0C\u4E0D\u63D0\u4F9B\u4E0B\u8F7D\uFF09" }),
        el("ul", null, msg.attachments.map(function (a) {
          return el("li", null, [
            el("span", { class: "att-name", text: "\u{1F4CE} " + a.filename + (a.inline ? "\uFF08\u5185\u5D4C\uFF09" : "") }),
            el("span", { class: "att-size", text: fmtSize(a.size) }),
          ]);
        })),
      ]));
    }
  }

  els.refresh.addEventListener("click", function () { loadInbox(true); });
  if (els.refreshInbox) els.refreshInbox.addEventListener("click", function () { loadInbox(true); });
  els.clear.addEventListener("click", function () {
    if (!state.address || !state.messages.length) { toast("\u6536\u4EF6\u7BB1\u5DF2\u7ECF\u662F\u7A7A\u7684"); return; }
    if (!confirm("\u786E\u5B9A\u6E05\u7A7A " + state.address + " \u7684\u5168\u90E8\u90AE\u4EF6\uFF1F")) return;
    api("DELETE", mailboxPath(state.address)).then(function (d) {
      state.messages = []; state.openId = null; renderInbox();
      toast("\u5DF2\u6E05\u7A7A " + d.deleted + " \u5C01\u90AE\u4EF6");
    }).catch(function (e) { toast(e.message, true); });
  });

  // ------------------------------------------------------------ polling
  function schedule() {
    clearInterval(state.timer);
    state.timer = setInterval(function () { if (!document.hidden) loadInbox(false); }, POLL_MS);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      state.unread = 0;
      document.title = CFG.siteName;
      loadInbox(false);
    }
  });

  // ------------------------------------------------------------ boot
  fillDomains();
  updateSuffix();
  if (CFG.domains.length) {
    var saved = null;
    try { saved = localStorage.getItem(LS_ADDR); } catch (e) {}
    var savedDomain = saved && saved.indexOf("@") > 0 ? saved.split("@")[1] : null;
    if (saved && CFG.domains.indexOf(savedDomain) >= 0) {
      setAddress(saved);
    } else {
      if (els.domain && CFG.defaultDomain) els.domain.value = CFG.defaultDomain;
      updateSuffix();
      if (needHuman()) setStatus("\u5B8C\u6210\u5DE6\u4FA7\u4EBA\u673A\u9A8C\u8BC1\u540E\u5C06\u81EA\u52A8\u751F\u6210\u90AE\u7BB1\u5730\u5740");
      requestAddress(null);
    }
  } else {
    setStatus("\u6682\u65E0\u53EF\u7528\u57DF\u540D", true);
  }
  schedule();
})();
`;
var ADMIN_JS = `/* tmail admin UI \u2014 single-admin panel at /admin. */
(function () {
  "use strict";

  var MAX_BG_SIDE = 1920;
  var MAX_BG_BYTES = 1024 * 1024;
  var WEBP_QUALITY = 0.8;

  var $ = function (id) { return document.getElementById(id); };
  var root = $("admin-root");
  var btnLogout = $("btn-logout");
  var btnTheme = $("theme-toggle");
  var toastEl = $("toast");

  var state = null;

  // ------------------------------------------------------------ utils
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (children || []).forEach(function (c) {
      if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  var toastTimer;
  function toast(msg, isErr) {
    toastEl.textContent = msg;
    toastEl.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = "toast"; }, 3000);
  }

  function fmtSize(n) {
    if (!n && n !== 0) return "0 B";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function api(method, path, body, rawContentType) {
    var opts = { method: method, headers: { accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) {
      if (rawContentType) {
        opts.headers["content-type"] = rawContentType;
        opts.body = body;
      } else {
        opts.headers["content-type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
    }
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: "bad_response", message: "\u670D\u52A1\u5668\u54CD\u5E94\u5F02\u5E38" }; })
        .then(function (data) {
          if (res.status === 401 && path !== "/admin/api/login") {
            renderLogin([]);
          }
          if (!res.ok || data.ok === false) {
            var err = new Error(data.message || ("HTTP " + res.status));
            err.code = data.error; err.status = res.status;
            throw err;
          }
          return data;
        });
    });
  }

  // ------------------------------------------------------------ theme
  var THEMES = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "\u8DDF\u968F\u7CFB\u7EDF", light: "\u6D45\u8272", dark: "\u6DF1\u8272" };
  var THEME_ICON = { auto: "\u25D0", light: "\u2600", dark: "\u263E" };
  function currentTheme() { try { return localStorage.getItem("tm-theme") || "auto"; } catch (e) { return "auto"; } }
  function applyTheme(t) {
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    try { if (t === "auto") localStorage.removeItem("tm-theme"); else localStorage.setItem("tm-theme", t); } catch (e) {}
    btnTheme.textContent = THEME_ICON[t];
    btnTheme.title = "\u4E3B\u9898\uFF1A" + THEME_LABEL[t] + "\uFF08\u70B9\u51FB\u5207\u6362\uFF09";
  }
  btnTheme.addEventListener("click", function () {
    var t = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    applyTheme(t);
    toast("\u4E3B\u9898\uFF1A" + THEME_LABEL[t]);
  });
  applyTheme(currentTheme());

  btnLogout.addEventListener("click", function () {
    api("POST", "/admin/api/logout").then(function () {
      state = null;
      btnLogout.hidden = true;
      renderLogin([]);
      toast("\u5DF2\u9000\u51FA\u767B\u5F55");
    }).catch(function (e) { toast(e.message, true); });
  });

  // ------------------------------------------------------------ login view
  function renderLogin(configErrors) {
    btnLogout.hidden = true;
    root.innerHTML = "";
    var pwInput = el("input", {
      class: "input", id: "login-pw", type: "password", autocomplete: "current-password",
      placeholder: "\u8BF7\u8F93\u5165\u7BA1\u7406\u5458\u5BC6\u7801", required: true,
    });
    var submitBtn = el("button", { class: "btn btn-primary btn-block", type: "submit", text: "\u767B\u5F55" });
    var errBox = el("p", { class: "note", style: "color:var(--danger)", hidden: true });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        var pw = pwInput.value;
        if (!pw) { pwInput.focus(); return; }
        submitBtn.disabled = true;
        errBox.hidden = true;
        api("POST", "/admin/api/login", { password: pw })
          .then(function () { return loadDashboard(); })
          .catch(function (err) {
            errBox.textContent = err.message;
            errBox.hidden = false;
            pwInput.select();
          })
          .then(function () { submitBtn.disabled = false; });
      },
    }, [
      el("div", { class: "field" }, [
        el("label", { class: "label", for: "login-pw", text: "\u7BA1\u7406\u5458\u5BC6\u7801\uFF08\u73AF\u5883\u53D8\u91CF ADMIN_PASSWORD\uFF09" }),
        pwInput,
      ]),
      submitBtn,
      errBox,
    ]);

    if (configErrors && configErrors.length) {
      root.appendChild(renderErrorsBox(configErrors));
    }
    root.appendChild(el("section", { class: "panel pad login-box" }, [
      el("h2", { class: "card-title", text: "\u7BA1\u7406\u5458\u767B\u5F55" }),
      form,
    ]));
    pwInput.focus();
  }

  function renderErrorsBox(errors) {
    return el("div", { class: "panel errors" }, [
      el("h3", { text: "\u914D\u7F6E\u63D0\u9192" }),
      el("ul", null, errors.map(function (msg) { return el("li", { text: msg }); })),
    ]);
  }

  // ------------------------------------------------------------ image compression (canvas -> WebP 0.8, max 1920, <= 1MB)
  function compressToWebP(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) return reject(new Error("\u65E0\u6CD5\u8BFB\u53D6\u56FE\u7247\u5C3A\u5BF8"));
        var scale = Math.min(1, MAX_BG_SIDE / Math.max(w, h));
        var tw = Math.max(1, Math.round(w * scale));
        var th = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement("canvas");
        canvas.width = tw;
        canvas.height = th;
        var ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("\u6D4F\u89C8\u5668\u4E0D\u652F\u6301 Canvas \u7ED8\u56FE"));
        ctx.drawImage(img, 0, 0, tw, th);
        canvas.toBlob(function (blob) {
          if (!blob) return reject(new Error("\u56FE\u7247\u538B\u7F29\u5931\u8D25"));
          if (blob.type !== "image/webp") {
            return reject(new Error("\u5F53\u524D\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u5BFC\u51FA WebP\uFF0C\u8BF7\u66F4\u6362\u73B0\u4EE3\u6D4F\u89C8\u5668"));
          }
          if (blob.size > MAX_BG_BYTES) {
            return reject(new Error("\u538B\u7F29\u540E\u4ECD\u6709 " + fmtSize(blob.size) + "\uFF0C\u8D85\u8FC7 1 MB \u4E0A\u9650\uFF0C\u8BF7\u6362\u4E00\u5F20\u66F4\u7B80\u5355\u7684\u56FE\u7247"));
          }
          resolve({ blob: blob, width: tw, height: th });
        }, "image/webp", WEBP_QUALITY);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("\u56FE\u7247\u89E3\u7801\u5931\u8D25\uFF0C\u8BF7\u9009\u62E9\u6709\u6548\u7684\u56FE\u7247\u6587\u4EF6"));
      };
      img.src = url;
    });
  }

  // ------------------------------------------------------------ dashboard
  function loadDashboard() {
    return api("GET", "/admin/api/state").then(function (data) {
      state = data;
      btnLogout.hidden = false;
      renderDashboard();
    });
  }

  function renderDashboard() {
    var d = state;
    var s = d.settings;
    root.innerHTML = "";

    if (d.errors && d.errors.length) {
      root.appendChild(renderErrorsBox(d.errors));
    }

    // ---- Stats & maintenance ----
    var btnClean = el("button", {
      class: "btn btn-sm", type: "button", text: "\u7ACB\u5373\u6E05\u7406\u8FC7\u671F\u90AE\u4EF6",
      onclick: function () {
        btnClean.disabled = true;
        api("POST", "/admin/api/cleanup").then(function (ns) {
          state = ns; renderDashboard(); toast("\u6E05\u7406\u5B8C\u6210");
        }).catch(function (e) { toast(e.message, true); btnClean.disabled = false; });
      },
    });
    root.appendChild(el("section", { class: "panel pad" }, [
      el("div", { class: "card-title" }, [el("span", { text: "\u8FD0\u884C\u6982\u89C8" }), btnClean]),
      el("div", { class: "stats" }, [
        el("div", null, [el("strong", { text: String(d.stats.messages) }), el("span", { class: "note", text: "\u6709\u6548\u90AE\u4EF6" })]),
        el("div", null, [el("strong", { text: String(d.stats.addresses) }), el("span", { class: "note", text: "\u6D3B\u8DC3\u90AE\u7BB1" })]),
        el("div", null, [el("strong", { text: fmtSize(d.stats.bytes) }), el("span", { class: "note", text: "\u90AE\u4EF6\u5360\u7528" })]),
        el("div", null, [el("strong", { text: String(d.domains.filter(function (x) { return x.enabled; }).length) + " / " + d.domains.length }), el("span", { class: "note", text: "\u542F\u7528\u57DF\u540D" })]),
      ]),
    ]));

    var grid = el("div", { class: "admin-grid" });
    grid.appendChild(buildSiteCard(s, d.limits));
    grid.appendChild(buildSecurityCard(s, d.turnstile));
    grid.appendChild(buildBackgroundCard(s, d.background));
    grid.appendChild(buildDomainsCard(d.domains));
    root.appendChild(grid);
  }

  function buildSiteCard(s, limits) {
    var inName = el("input", { class: "input", type: "text", maxlength: String(limits.siteName), value: s.siteName });
    var inSub = el("input", { class: "input", type: "text", maxlength: String(limits.siteSubtitle), value: s.siteSubtitle });
    var inRet = el("input", { class: "input", type: "number", min: String(limits.retentionHours[0]), max: String(limits.retentionHours[1]), value: String(s.retentionHours) });
    var inMax = el("input", { class: "input", type: "number", min: String(limits.maxPerAddress[0]), max: String(limits.maxPerAddress[1]), value: String(s.maxPerAddress) });
    var inKB = el("input", { class: "input", type: "number", min: String(limits.maxMessageKB[0]), max: String(limits.maxMessageKB[1]), value: String(s.maxMessageKB) });
    var saveBtn = el("button", { class: "btn btn-primary", type: "submit", text: "\u4FDD\u5B58\u8BBE\u7F6E" });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        saveBtn.disabled = true;
        api("PUT", "/admin/api/settings", {
          siteName: inName.value.trim(),
          siteSubtitle: inSub.value.trim(),
          retentionHours: Number(inRet.value),
          maxPerAddress: Number(inMax.value),
          maxMessageKB: Number(inKB.value),
        }).then(function (ns) {
          state = ns; renderDashboard(); toast("\u7AD9\u70B9\u4E0E\u90AE\u4EF6\u8BBE\u7F6E\u5DF2\u751F\u6548");
        }).catch(function (err) { toast(err.message, true); saveBtn.disabled = false; });
      },
    }, [
      el("div", { class: "field" }, [el("label", { class: "label", text: "\u7F51\u7AD9\u540D" }), inName]),
      el("div", { class: "field" }, [el("label", { class: "label", text: "\u526F\u6807\u9898" }), inSub]),
      el("div", { class: "num-grid" }, [
        el("div", { class: "field" }, [el("label", { class: "label", text: "\u4FDD\u7559\u65F6\u957F\uFF08\u5C0F\u65F6\uFF09" }), inRet]),
        el("div", { class: "field" }, [el("label", { class: "label", text: "\u6BCF\u5730\u5740\u6700\u591A\u5C01\u6570" }), inMax]),
        el("div", { class: "field" }, [el("label", { class: "label", text: "\u5355\u5C01\u4E0A\u9650\uFF08KB\uFF09" }), inKB]),
      ]),
      saveBtn,
    ]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "\u7AD9\u70B9\u4E0E\u6536\u4FE1\u9650\u989D" }), el("small", { text: "\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548" })]),
      form,
    ]);
  }

  function buildSecurityCard(s, ts) {
    var chkCustom = el("input", { type: "checkbox", checked: s.customPrefixEnabled });
    var chkTs = el("input", { type: "checkbox", checked: s.turnstileEnabled });
    var inKey = el("input", { class: "input mono", type: "text", maxlength: "100", value: s.turnstileSiteKey, placeholder: "0x4AAAAAAA..." });
    var saveBtn = el("button", { class: "btn btn-primary", type: "submit", text: "\u4FDD\u5B58\u5F00\u5173\u4E0E\u9A8C\u8BC1\u8BBE\u7F6E" });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        saveBtn.disabled = true;
        api("PUT", "/admin/api/settings", {
          customPrefixEnabled: chkCustom.checked,
          turnstileEnabled: chkTs.checked,
          turnstileSiteKey: inKey.value.trim(),
        }).then(function (ns) {
          state = ns; renderDashboard(); toast("\u5F00\u5173\u4E0E\u9A8C\u8BC1\u8BBE\u7F6E\u5DF2\u751F\u6548");
        }).catch(function (err) { toast(err.message, true); saveBtn.disabled = false; });
      },
    }, [
      el("label", { class: "switch" }, [chkCustom, el("span", { text: "\u5141\u8BB8\u81EA\u5B9A\u4E49\u90AE\u7BB1\u524D\u7F00\uFF083-30 \u4F4D\u5C0F\u5199\u5B57\u6BCD/\u6570\u5B57\uFF0C\u5173\u95ED\u65F6 API \u540C\u6B65\u62D2\u7EDD\uFF09" })]),
      el("label", { class: "switch" }, [chkTs, el("span", { text: "\u5F00\u542F Cloudflare Turnstile \u4EBA\u673A\u9A8C\u8BC1\uFF08\u751F\u6210/\u8BBE\u7F6E\u5730\u5740\u65F6\u9A8C\u4E00\u6B21\uFF0C\u8BB0\u4F4F 30 \u5206\u949F\uFF09" })]),
      el("div", { class: "field" }, [
        el("label", { class: "label", text: "Turnstile Site Key\uFF08\u516C\u5F00\u5BC6\u94A5\uFF09" }),
        inKey,
      ]),
      el("p", { class: "note secret-hint" }, [
        "Secret Key \u72B6\u6001\uFF1A",
        s.turnstileSecretConfigured
          ? el("span", { class: "pill pill-on", text: "\u5DF2\u5728\u73AF\u5883\u53D8\u91CF\u914D\u7F6E\uFF08\u4E0D\u56DE\u663E\uFF09" })
          : el("span", { class: "pill pill-off", text: "\u672A\u914D\u7F6E TURNSTILE_SECRET_KEY" }),
      ]),
      ts.error ? el("p", { class: "note note-warn", text: ts.error }) : null,
      el("div", { class: "field" }, [saveBtn]),
    ]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "\u529F\u80FD\u5F00\u5173\u4E0E Turnstile" })]),
      form,
    ]);
  }

  function buildBackgroundCard(s, bg) {
    var preview = el("div", { class: "bg-preview" });
    var previewLabel = el("span", { text: bg ? ("\u81EA\u5B9A\u4E49\u80CC\u666F \xB7 " + fmtSize(bg.size)) : "\u5F53\u524D\u4F7F\u7528\u9ED8\u8BA4\u7EFF\u8272\u6E10\u53D8" });
    if (bg) {
      preview.style.backgroundImage = "url('" + bg.url + "')";
      preview.style.opacity = String(s.bgOpacity / 100);
    }
    preview.appendChild(previewLabel);

    var fileInput = el("input", { type: "file", accept: "image/*", hidden: true });
    var btnPick = el("button", { class: "btn btn-primary", type: "button", text: bg ? "\u66F4\u6362\u80CC\u666F\u56FE" : "\u4E0A\u4F20\u80CC\u666F\u56FE", onclick: function () { fileInput.click(); } });
    var btnDel = el("button", {
      class: "btn btn-danger", type: "button", text: "\u5220\u9664\u80CC\u666F\u56FE", disabled: !bg,
      onclick: function () {
        if (!confirm("\u786E\u5B9A\u5220\u9664\u81EA\u5B9A\u4E49\u80CC\u666F\u56FE\uFF0C\u6062\u590D\u9ED8\u8BA4\u7EFF\u8272\u6E10\u53D8\uFF1F")) return;
        btnDel.disabled = true;
        api("DELETE", "/admin/api/background").then(function (ns) {
          state = ns; renderDashboard(); toast("\u5DF2\u6062\u590D\u9ED8\u8BA4\u80CC\u666F");
        }).catch(function (err) { toast(err.message, true); btnDel.disabled = false; });
      },
    });

    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      btnPick.disabled = true;
      btnPick.textContent = "\u538B\u7F29\u4E0A\u4F20\u4E2D\u2026";
      compressToWebP(file)
        .then(function (res) {
          return api("PUT", "/admin/api/background", res.blob, "image/webp").then(function (ns) {
            state = ns; renderDashboard();
            toast("\u80CC\u666F\u56FE\u5DF2\u66F4\u65B0\uFF08" + res.width + "\xD7" + res.height + "\uFF0C" + fmtSize(res.blob.size) + "\uFF09");
          });
        })
        .catch(function (err) {
          toast(err.message, true);
          btnPick.disabled = false;
          btnPick.textContent = bg ? "\u66F4\u6362\u80CC\u666F\u56FE" : "\u4E0A\u4F20\u80CC\u666F\u56FE";
        });
    });

    var range = el("input", { type: "range", min: "0", max: "100", value: String(s.bgOpacity) });
    var out = el("output", { text: s.bgOpacity + "%" });
    var btnOp = el("button", {
      class: "btn btn-sm", type: "button", text: "\u4FDD\u5B58\u4E0D\u900F\u660E\u5EA6",
      onclick: function () {
        btnOp.disabled = true;
        api("PUT", "/admin/api/settings", { bgOpacity: Number(range.value) }).then(function (ns) {
          state = ns; renderDashboard(); toast("\u80CC\u666F\u4E0D\u900F\u660E\u5EA6\u5DF2\u4FDD\u5B58");
        }).catch(function (err) { toast(err.message, true); btnOp.disabled = false; });
      },
    });
    range.addEventListener("input", function () {
      out.textContent = range.value + "%";
      if (bg) preview.style.opacity = String(Number(range.value) / 100);
    });

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "\u80CC\u666F\u56FE\u8BBE\u7F6E" }), el("small", { text: "\u524D\u7AEF\u81EA\u52A8\u538B\u81F3 \u22641920px WebP" })]),
      preview,
      fileInput,
      el("div", { class: "btn-row" }, [btnPick, btnDel]),
      el("p", { class: "note", text: "\u4E0A\u4F20\u65F6\u6D4F\u89C8\u5668\u81EA\u52A8\u7F29\u653E\uFF08\u6700\u957F\u8FB9 \u2264 1920px\uFF09\u5E76\u8F6C WebP\uFF08\u8D28\u91CF 0.8\uFF09\uFF0C\u8D85\u8FC7 1 MB \u5C06\u62D2\u7EDD\uFF1B\u670D\u52A1\u7AEF\u4E8C\u6B21\u6821\u9A8C\u540E\u5B58\u5165 D1\u3002" }),
      el("div", { class: "field" }, [
        el("label", { class: "label", text: "\u80CC\u666F\u4E0D\u900F\u660E\u5EA6\uFF080% - 100%\uFF09" }),
        el("div", { class: "range-row" }, [range, out, btnOp]),
      ]),
    ]);
  }

  function buildDomainsCard(domains) {
    var inDom = el("input", { class: "input mono", type: "text", placeholder: "\u4F8B\u5982 mail.example.com" });
    var btnAdd = el("button", { class: "btn btn-primary", type: "submit", text: "\u6DFB\u52A0" });
    var addForm = el("form", {
      class: "btn-row",
      onsubmit: function (e) {
        e.preventDefault();
        var dom = inDom.value.trim();
        if (!dom) { inDom.focus(); return; }
        btnAdd.disabled = true;
        api("POST", "/admin/api/domains", { domain: dom }).then(function (ns) {
          state = ns; renderDashboard(); toast("\u5DF2\u6DFB\u52A0\u57DF\u540D " + dom);
        }).catch(function (err) { toast(err.message, true); btnAdd.disabled = false; });
      },
    }, [inDom, btnAdd]);
    btnAdd.style.flex = "none";

    var tbody = el("tbody", null, domains.length ? domains.map(function (item) {
      var badges = [];
      if (item.isDefault) badges.push(el("span", { class: "pill pill-def", text: "\u9ED8\u8BA4" }));
      badges.push(el("span", { class: "pill " + (item.enabled ? "pill-on" : "pill-off"), text: item.enabled ? "\u5DF2\u542F\u7528" : "\u5DF2\u505C\u7528" }));

      var actToggle = el("button", {
        class: "btn btn-sm", type: "button", text: item.enabled ? "\u505C\u7528" : "\u542F\u7528",
        disabled: item.isDefault && item.enabled,
        title: item.isDefault ? "\u9ED8\u8BA4\u57DF\u540D\u4E0D\u80FD\u76F4\u63A5\u505C\u7528" : "",
        onclick: function () {
          api("PATCH", "/admin/api/domains/" + item.id, { enabled: !item.enabled }).then(function (ns) {
            state = ns; renderDashboard(); toast(item.domain + (item.enabled ? " \u5DF2\u505C\u7528" : " \u5DF2\u542F\u7528"));
          }).catch(function (err) { toast(err.message, true); });
        },
      });
      var actDef = el("button", {
        class: "btn btn-sm", type: "button", text: "\u8BBE\u4E3A\u9ED8\u8BA4", disabled: item.isDefault,
        onclick: function () {
          api("PATCH", "/admin/api/domains/" + item.id, { isDefault: true }).then(function (ns) {
            state = ns; renderDashboard(); toast("\u5DF2\u5C06 " + item.domain + " \u8BBE\u4E3A\u9ED8\u8BA4\u57DF\u540D");
          }).catch(function (err) { toast(err.message, true); });
        },
      });
      var actDel = el("button", {
        class: "btn btn-sm btn-danger", type: "button", text: "\u5220\u9664",
        onclick: function () {
          if (!confirm("\u786E\u5B9A\u5220\u9664\u57DF\u540D " + item.domain + "\uFF1F\u5DF2\u6536\u90AE\u4EF6\u4E0D\u4F1A\u88AB\u5220\u9664\uFF0C\u4F46\u4E4B\u540E\u4E0D\u518D\u63A5\u6536\u53D1\u5F80\u8BE5\u57DF\u540D\u7684\u4FE1\u3002")) return;
          api("DELETE", "/admin/api/domains/" + item.id).then(function (ns) {
            state = ns; renderDashboard(); toast("\u5DF2\u5220\u9664\u57DF\u540D " + item.domain);
          }).catch(function (err) { toast(err.message, true); });
        },
      });

      return el("tr", null, [
        el("td", null, [el("div", { class: "domain-name", text: item.domain }), el("div", { style: "display:flex;gap:4px;margin-top:4px" }, badges)]),
        el("td", { class: "actions" }, [actDef, actToggle, actDel]),
      ]);
    }) : [el("tr", null, [el("td", { colspan: "2", class: "note", text: "\u6682\u65E0\u57DF\u540D\uFF0C\u8BF7\u5148\u5728\u4E0A\u65B9\u6DFB\u52A0\u3002" })])]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "\u57DF\u540D\u7BA1\u7406" })]),
      el("p", {
        class: "note note-warn",
        text: "\u63D0\u793A\uFF1A\u5728\u8FD9\u91CC\u6DFB\u52A0\u57DF\u540D\u4E0D\u7B49\u4E8E\u80FD\u6536\u4FE1\uFF01\u6BCF\u4E2A\u65B0\u57DF\u540D\u90FD\u8FD8\u9700\u8981\u5728 Cloudflare \u63A7\u5236\u53F0\u624B\u52A8\u5F00\u542F Email Routing\uFF0C\u5E76\u5C06 Catch-all \u5730\u5740\u52A8\u4F5C\u6307\u5411\u672C Worker\u3002",
      }),
      addForm,
      el("table", { class: "table" }, [
        el("thead", null, [el("tr", null, [el("th", { text: "\u57DF\u540D / \u72B6\u6001" }), el("th", { style: "text-align:right", text: "\u64CD\u4F5C" })])]),
        tbody,
      ]),
    ]);
  }

  // ------------------------------------------------------------ boot
  api("GET", "/admin/api/session").then(function (res) {
    if (res.loggedIn) return loadDashboard();
    renderLogin(res.configErrors || []);
  }).catch(function (e) {
    root.innerHTML = "";
    root.appendChild(renderErrorsBox(["\u65E0\u6CD5\u8FDE\u63A5\u540E\u53F0\u63A5\u53E3\uFF1A" + e.message]));
  });
})();
`;
var STYLE_CSS = '/* tmail \u2014 style aligned with oss-x.com blog: lotus-pond green, warm paper, hairlines, soft translucency. */\n:root {\n  --accent: #2e5c3e;\n  --accent-hover: #24492f;\n  --accent-2: #7d9b76;\n  --accent-ink: #f7f5ee;\n  --accent-soft: rgba(46, 92, 62, .08);\n  --bg: #f6f3ec;\n  --surface-2: rgba(125, 155, 118, .12);\n  --panel: rgba(252, 250, 244, .68);\n  --panel-solid: #fbf9f3;\n  --input-bg: rgba(255, 255, 255, .55);\n  --text: #2c2c26;\n  --muted: #7a7769;\n  --border: rgba(96, 92, 74, .18);\n  --border-strong: rgba(96, 92, 74, .34);\n  --danger: #a4443c;\n  --warn-bg: rgba(202, 164, 74, .13);\n  --warn-text: #7c5f1e;\n  --code-bg: rgba(46, 92, 62, .10);\n  --font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;\n  --serif: Georgia, "Songti SC", "Noto Serif SC", "SimSun", serif;\n  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;\n  --bg-gradient: radial-gradient(1100px 560px at 12% -10%, rgba(168, 196, 152, .30), transparent 62%),\n                 radial-gradient(900px 560px at 108% 6%, rgba(214, 205, 172, .34), transparent 60%),\n                 linear-gradient(165deg, #f8f5ee 0%, #f1f2e7 52%, #e7efe0 100%);\n  color-scheme: light;\n}\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n    --accent: #9dbf9f; --accent-hover: #b4d2b5; --accent-2: #7d9b76; --accent-ink: #16241a; --accent-soft: rgba(157, 191, 159, .13);\n    --bg: #171a16; --surface-2: rgba(157, 191, 159, .10); --panel: rgba(28, 32, 27, .72); --panel-solid: #1e221d;\n    --input-bg: rgba(0, 0, 0, .22); --text: #e9e7dc; --muted: #a5a294;\n    --border: rgba(233, 231, 220, .14); --border-strong: rgba(233, 231, 220, .28);\n    --danger: #d08a82; --warn-bg: rgba(202, 164, 74, .14); --warn-text: #e3c98a; --code-bg: rgba(157, 191, 159, .15);\n    --bg-gradient: radial-gradient(1100px 560px at 12% -10%, rgba(125, 155, 118, .14), transparent 62%),\n                   radial-gradient(900px 560px at 108% 6%, rgba(120, 110, 80, .12), transparent 60%),\n                   linear-gradient(165deg, #141713 0%, #181d17 55%, #1b241c 100%);\n    color-scheme: dark;\n  }\n}\n:root[data-theme="dark"] {\n  --accent: #9dbf9f; --accent-hover: #b4d2b5; --accent-2: #7d9b76; --accent-ink: #16241a; --accent-soft: rgba(157, 191, 159, .13);\n  --bg: #171a16; --surface-2: rgba(157, 191, 159, .10); --panel: rgba(28, 32, 27, .72); --panel-solid: #1e221d;\n  --input-bg: rgba(0, 0, 0, .22); --text: #e9e7dc; --muted: #a5a294;\n  --border: rgba(233, 231, 220, .14); --border-strong: rgba(233, 231, 220, .28);\n  --danger: #d08a82; --warn-bg: rgba(202, 164, 74, .14); --warn-text: #e3c98a; --code-bg: rgba(157, 191, 159, .15);\n  --bg-gradient: radial-gradient(1100px 560px at 12% -10%, rgba(125, 155, 118, .14), transparent 62%),\n           radial-gradient(900px 560px at 108% 6%, rgba(120, 110, 80, .12), transparent 60%),\n           linear-gradient(165deg, #141713 0%, #181d17 55%, #1b241c 100%);\n  color-scheme: dark;\n}\n\n/* ---------- reset ---------- */\n*, *::before, *::after { box-sizing: border-box; }\nhtml { -webkit-text-size-adjust: 100%; }\nhtml, body { margin: 0; padding: 0; max-width: 100%; overflow-x: hidden; }\nbody { min-height: 100vh; background: var(--bg); color: var(--text); font: 14px/1.65 var(--font); }\nh1, h2, h3 { font-family: var(--serif); letter-spacing: .01em; margin: 0; font-weight: 600; }\nbutton, input, select, textarea { font: inherit; color: inherit; }\na { color: var(--accent); }\n.mono { font-family: var(--mono); }\n[hidden] { display: none !important; }\n\n/* ---------- background ---------- */\n.bg-layer { position: fixed; inset: 0; z-index: -1; pointer-events: none; }\n.bg-default { background: var(--bg-gradient); }\n.bg-image { background-size: cover; background-position: center; background-repeat: no-repeat; }\n\n/* ---------- panels ---------- */\n.panel {\n  background: var(--panel);\n  border: 1px solid var(--border);\n  border-radius: 10px;\n  box-shadow: 0 1px 2px rgba(60, 58, 44, .04), 0 10px 32px rgba(60, 58, 44, .05);\n  -webkit-backdrop-filter: blur(14px) saturate(1.05);\n  backdrop-filter: blur(14px) saturate(1.05);\n}\n.has-custom-bg .panel { background: var(--panel); }\n.pad { padding: 18px; }\n\n.shell { max-width: 1180px; margin: 0 auto; padding: 26px 22px 40px; }\n.site-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 20px 26px; }\n.brand { min-width: 0; }\n.site-name { font-size: 27px; line-height: 1.2; overflow-wrap: anywhere; display: flex; align-items: center; gap: 10px; }\n.brand-mark { color: var(--accent); font-size: 24px; line-height: 1; }\n.site-subtitle { margin: 6px 0 0 34px; color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }\n\n.layout { display: grid; grid-template-columns: 302px minmax(0, 1fr); gap: 18px; margin-top: 18px; align-items: start; }\n.sidebar { padding: 22px; position: sticky; top: 18px; min-width: 0; }\n.main { padding: 22px 26px; min-width: 0; min-height: 60vh; }\n\n/* ---------- controls ---------- */\n.label { display: block; font-size: 12px; color: var(--muted); letter-spacing: .04em; margin-bottom: 6px; }\n.field { margin: 14px 0; }\n.input {\n  width: 100%; min-width: 0; height: 40px; padding: 0 12px; border-radius: 7px;\n  background: var(--input-bg); border: 1px solid var(--border-strong); outline: none;\n  transition: border-color .15s, box-shadow .15s;\n}\n.input:focus { border-color: var(--accent-2); box-shadow: 0 0 0 3px var(--accent-soft); }\nselect.input { padding-right: 6px; }\n.input-group { display: flex; min-width: 0; }\n.input-group .input { flex: 1; border-right: 0; border-radius: 7px 0 0 7px; }\n.input-suffix {\n  display: flex; align-items: center; padding: 0 10px; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n  border: 1px solid var(--border-strong); border-radius: 0 7px 7px 0; background: var(--surface-2); color: var(--muted); font-size: 12px;\n}\n.btn {\n  display: inline-flex; align-items: center; justify-content: center; gap: 6px;\n  height: 40px; padding: 0 16px; cursor: pointer; user-select: none; white-space: nowrap; border-radius: 7px;\n  background: rgba(255, 255, 255, .28); border: 1px solid var(--border-strong); color: var(--text);\n  transition: border-color .15s, color .15s, background .15s;\n}\n.btn:hover { border-color: var(--accent-2); color: var(--accent); background: var(--accent-soft); }\n.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }\n.btn:disabled { opacity: .55; cursor: not-allowed; }\n.btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; letter-spacing: .02em; }\n.btn-primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); color: var(--accent-ink); }\n.btn-danger { color: var(--danger); }\n.btn-danger:hover { border-color: var(--danger); color: var(--danger); background: rgba(220, 38, 38, .08); }\n.btn-block { width: 100%; }\n.btn-sm { height: 32px; padding: 0 12px; font-size: 12px; }\n.btn-icon { width: 40px; padding: 0; font-size: 17px; border-radius: 999px; }\n.btn-row { display: flex; gap: 8px; margin: 10px 0; }\n.btn-row > .btn { flex: 1; min-width: 0; }\n.site-header .btn-row { margin: 0; }\n.site-header .btn-row > .btn { flex: none; }\n.only-mobile { display: none !important; }\n\n.note { margin: 8px 0 0; font-size: 12px; color: var(--muted); }\n.note-warn { padding: 9px 12px; background: var(--warn-bg); color: var(--warn-text); border: 1px solid rgba(202, 164, 74, .35); border-radius: 7px; }\n.meta-info { border-top: 1px dashed var(--border); padding-top: 10px; margin-top: 14px; }\n\n/* ---------- sidebar ---------- */\n.addr-box .addr {\n  padding: 12px; background: var(--input-bg); border: 1px solid var(--border); border-radius: 7px;\n  font-size: 14px; word-break: break-all; overflow-wrap: anywhere; min-height: 46px; user-select: all;\n}\n.addr-box .btn-row { margin-bottom: 0; }\n.sidebar-more > .btn-block { margin-top: 2px; }\n.ts-box { margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--border); }\n.ts-widget { min-height: 65px; max-width: 100%; overflow: hidden; }\n\n/* ---------- inbox ---------- */\n.main-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; border-bottom: 1px solid var(--border); padding-bottom: 14px; }\n.main-head-right { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }\n.btn-refresh .refresh-icon { display: inline-block; font-size: 15px; line-height: 1; }\n.btn-refresh.spinning .refresh-icon { animation: spin .7s linear infinite; }\n@keyframes spin { to { transform: rotate(360deg); } }\n.main-head h2 { font-size: 21px; }\n.count { display: inline-block; min-width: 24px; padding: 0 7px; font: 600 12px/20px var(--mono); text-align: center; background: var(--accent-soft); color: var(--accent); border: 1px solid rgba(46, 92, 62, .25); border-radius: 999px; vertical-align: middle; }\n.status { font-size: 12px; color: var(--muted); }\n.status.err { color: var(--danger); }\n.notice { margin-top: 14px; padding: 10px 14px; background: var(--warn-bg); color: var(--warn-text); border: 1px solid rgba(202, 164, 74, .35); border-radius: 7px; font-size: 13px; }\n.inbox { list-style: none; margin: 0; padding: 0; }\n.empty { padding: 48px 12px; text-align: center; color: var(--muted); }\n.empty p { margin: 4px 0; }\n\n.mail { border-bottom: 1px solid var(--border); }\n.mail-row {\n  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; padding: 14px 12px; cursor: pointer;\n  border-left: 2px solid transparent; border-radius: 6px; outline: none; transition: background .15s;\n}\n.mail-row:hover, .mail-row:focus-visible { background: var(--accent-soft); }\n.mail.open > .mail-row { border-left-color: var(--accent); background: var(--accent-soft); }\n.mail.new > .mail-row { animation: flash 1.6s ease-out 1; }\n@keyframes flash { from { background: rgba(125, 155, 118, .35); } to { background: transparent; } }\n.mail-from { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.mail-time { font-size: 12px; color: var(--muted); white-space: nowrap; font-family: var(--mono); }\n.mail-subject { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.mail-preview { grid-column: 1 / -1; font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.mail-tags { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }\n.tag { font-size: 11px; padding: 1px 8px; border: 1px solid var(--border); border-radius: 999px; color: var(--muted); background: rgba(255,255,255,.3); }\n.code-badge {\n  display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; cursor: pointer;\n  font: 700 13px var(--mono); letter-spacing: .08em; background: var(--code-bg); color: var(--accent); border: 1px solid rgba(46, 92, 62, .35); border-radius: 999px;\n}\n.code-badge:hover { background: var(--accent); color: var(--accent-ink); }\n\n/* ---------- detail ---------- */\n.mail-detail { padding: 6px 12px 18px 14px; border-left: 2px solid var(--accent-2); }\n.detail-subject { font-size: 18px; margin: 8px 0; overflow-wrap: anywhere; }\n.detail-meta { font-size: 12px; color: var(--muted); display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 10px; }\n.detail-meta dt { white-space: nowrap; }\n.detail-meta dd { margin: 0; overflow-wrap: anywhere; }\n.code-box {\n  display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 12px 0; padding: 12px 14px;\n  background: var(--code-bg); border: 1px solid rgba(46, 92, 62, .3); border-radius: 8px;\n}\n.code-box .label { margin: 0; }\n.code-value { font: 700 26px/1.2 var(--mono); letter-spacing: .18em; color: var(--accent); overflow-wrap: anywhere; }\n.code-box .btn { margin-left: auto; }\n.detail-bar { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 8px; align-items: center; }\n.tabs { display: inline-flex; }\n.tabs .btn { border-right-width: 0; }\n.tabs .btn:last-child { border-right-width: 1px; }\n.tabs .btn.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }\n.detail-bar .spacer { flex: 1; }\n.remote-hint { font-size: 12px; color: var(--muted); }\n.frame-wrap { background: #fff; border: 1px solid var(--border); border-radius: 8px; max-width: 100%; overflow: hidden; }\n.frame-wrap iframe { display: block; width: 100%; min-height: 160px; border: 0; background: #fff; }\n.text-body {\n  margin: 0; padding: 14px; max-width: 100%; overflow-x: auto; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere;\n  font: 13px/1.65 var(--mono); background: var(--input-bg); border: 1px solid var(--border); border-radius: 8px;\n}\nmark.code-hl, .code-hl { background: rgba(227, 201, 138, .55); color: inherit; padding: 0 2px; border-radius: 3px; font-weight: 700; }\n.attachments { margin-top: 12px; }\n.attachments ul { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); }\n.attachments li { display: flex; gap: 10px; justify-content: space-between; padding: 8px 10px; border-bottom: 1px solid var(--border); font-size: 13px; }\n.attachments li:last-child { border-bottom: 0; }\n.att-name { overflow-wrap: anywhere; min-width: 0; }\n.att-size { color: var(--muted); font-family: var(--mono); white-space: nowrap; font-size: 12px; }\n\n/* ---------- toast ---------- */\n.toast {\n  position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); opacity: 0; pointer-events: none;\n  max-width: calc(100vw - 32px); padding: 10px 16px; background: var(--panel-solid); color: var(--text);\n  border: 1px solid rgba(46, 92, 62, .4); border-radius: 8px; box-shadow: 0 12px 32px rgba(60, 58, 44, .14); transition: opacity .2s, transform .2s; z-index: 50;\n}\n.toast.show { opacity: 1; transform: translate(-50%, 0); }\n.toast.err { border-color: var(--danger); }\n\n/* ---------- admin ---------- */\n.admin-root { display: grid; gap: 12px; margin-top: 12px; }\n.admin-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; }\n.card-title { font-size: 17px; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }\n.card-title small { font: 12px var(--font); color: var(--muted); letter-spacing: 0; }\n.errors { border: 1px solid rgba(164, 68, 60, .35); border-radius: 8px; background: rgba(164, 68, 60, .07); padding: 12px 16px; }\n.errors h3 { font-size: 15px; color: var(--danger); margin-bottom: 6px; }\n.errors ul { margin: 0; padding-left: 18px; }\n.switch { display: flex; align-items: center; gap: 10px; margin: 12px 0; cursor: pointer; }\n.switch input { width: 18px; height: 18px; accent-color: var(--accent); margin: 0; }\n.range-row { display: flex; align-items: center; gap: 10px; }\n.range-row input[type="range"] { flex: 1; accent-color: var(--accent); }\n.range-row output { width: 48px; text-align: right; font-family: var(--mono); }\n.num-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }\n.table { width: 100%; border-collapse: collapse; font-size: 13px; }\n.table th, .table td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--border); vertical-align: middle; }\n.table th { font-weight: 600; color: var(--muted); font-size: 12px; }\n.table td.actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }\n.domain-name { font-family: var(--mono); overflow-wrap: anywhere; }\n.pill { display: inline-block; font-size: 11px; padding: 0 8px; border: 1px solid currentColor; border-radius: 999px; }\n.pill-on { color: var(--accent); }\n.pill-off { color: var(--muted); }\n.pill-def { color: var(--accent-ink); background: var(--accent); border-color: var(--accent); }\n.bg-preview { width: 100%; aspect-ratio: 16 / 9; background: var(--bg-gradient) center / cover no-repeat; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; display: flex; align-items: flex-end; }\n.bg-preview span { background: var(--panel); padding: 4px 8px; font-size: 12px; }\n.stats { display: flex; flex-wrap: wrap; gap: 18px; }\n.stats div { min-width: 90px; }\n.stats strong { display: block; font: 700 22px var(--mono); color: var(--accent); }\n.login-box { max-width: 380px; margin: 8vh auto 0; width: 100%; }\n.secret-hint { font-family: var(--mono); font-size: 12px; }\n\n/* ---------- responsive: sidebar collapses on top, everything stacks ---------- */\n@media (max-width: 820px) {\n  .shell { padding: 10px; }\n  .layout { grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 10px; }\n  .sidebar { position: static; padding: 12px; }\n  .only-mobile { display: inline-flex !important; }\n  .sidebar-more { display: none; padding-top: 4px; }\n  .sidebar.open .sidebar-more { display: block; }\n  .main { padding: 12px; min-height: 40vh; }\n  .site-header { padding: 12px 14px; }\n  .site-name { font-size: 20px; }\n  .admin-grid { grid-template-columns: minmax(0, 1fr); }\n  .num-grid { grid-template-columns: minmax(0, 1fr); }\n  .code-box .btn { margin-left: 0; width: 100%; }\n  .code-value { font-size: 22px; }\n}\n@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }\n';

// src/views.ts
var THEME_BOOT = `(function(){try{var p=localStorage.getItem('tm-theme');if(p==='light'||p==='dark')document.documentElement.setAttribute('data-theme',p);}catch(e){}})();`;
var FAVICON = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#2e5c3e"/><path d="M6 10h20v13H6z" fill="none" stroke="#fff" stroke-width="2"/><path d="M6 10l10 8 10-8" fill="none" stroke="#fff" stroke-width="2"/></svg>`
);
function backgroundLayer(bg) {
  if (!bg) return `<div class="bg-layer bg-default" aria-hidden="true"></div>`;
  const op = Math.min(100, Math.max(0, bg.opacity)) / 100;
  return `<div class="bg-layer bg-image" aria-hidden="true" style="background-image:url('${escapeHtml2(bg.url)}');opacity:${op}"></div>`;
}
__name(backgroundLayer, "backgroundLayer");
function pageCsp(nonce, turnstile, extraImg = "") {
  const cf = turnstile ? " https://challenges.cloudflare.com" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${cf}`,
    `frame-src 'self'${cf}`,
    `img-src 'self' data:${extraImg}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${cf}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; ");
}
__name(pageCsp, "pageCsp");
function renderIndex(cfg, nonce) {
  const name = escapeHtml2(cfg.siteName);
  const sub = escapeHtml2(cfg.siteSubtitle);
  const customBlock = cfg.customPrefix ? `
      <div class="field">
        <label class="label" for="prefix">\u81EA\u5B9A\u4E49\u524D\u7F00</label>
        <div class="input-group">
          <input id="prefix" class="input mono" type="text" inputmode="latin" autocomplete="off" autocapitalize="off" spellcheck="false"
                 maxlength="30" placeholder="3-30 \u4F4D\u5C0F\u5199\u5B57\u6BCD/\u6570\u5B57">
          <span class="input-suffix mono" id="prefix-suffix">@</span>
        </div>
        <button id="btn-custom" class="btn btn-block" type="button">\u4F7F\u7528\u6B64\u524D\u7F00</button>
        <p class="note note-warn">\u26A0 \u81EA\u5B9A\u4E49\u5730\u5740\u4EFB\u4F55\u77E5\u9053\u5B83\u7684\u4EBA\u90FD\u80FD\u770B\u4FE1\uFF0C\u8BF7\u52FF\u7528\u4E8E\u91CD\u8981\u8D26\u53F7\u3002</p>
      </div>` : "";
  const tsBlock = cfg.turnstile.active ? `
      <div id="ts-box" class="ts-box" hidden>
        <div class="label">\u4EBA\u673A\u9A8C\u8BC1</div>
        <div id="ts-widget" class="ts-widget"></div>
        <p class="note">\u751F\u6210\u6216\u8BBE\u7F6E\u5730\u5740\u524D\u9700\u8981\u9A8C\u8BC1\uFF0C\u901A\u8FC7\u540E 30 \u5206\u949F\u5185\u4E0D\u518D\u91CD\u590D\u9A8C\u8BC1\u3002</p>
      </div>` : "";
  const tsScript = cfg.turnstile.active ? `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer><\/script>` : "";
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${name}</title>
<meta name="description" content="${sub}">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/assets/style.css?v=${ASSET_VERSION}">
<script nonce="${nonce}">${THEME_BOOT}<\/script>
<script id="tm-config" type="application/json">${scriptJson(cfg)}<\/script>
${tsScript}
</head>
<body class="${cfg.background ? "has-custom-bg" : ""}">
${backgroundLayer(cfg.background)}
<div class="shell">
  <header class="site-header panel">
    <div class="brand">
      <h1 class="site-name"><span class="brand-mark" aria-hidden="true">\u2733</span>${name}</h1>
      ${sub ? `<p class="site-subtitle">${sub}</p>` : ""}
    </div>
    <button id="theme-toggle" class="btn btn-icon" type="button" title="\u4E3B\u9898\uFF1A\u8DDF\u968F\u7CFB\u7EDF" aria-label="\u5207\u6362\u4E3B\u9898">\u25D0</button>
  </header>

  <div class="layout">
    <aside class="sidebar panel" id="sidebar">
      <div class="addr-box">
        <div class="label">\u5F53\u524D\u90AE\u7BB1</div>
        <div id="addr" class="addr mono" aria-live="polite">\u2014</div>
        <div class="btn-row">
          <button id="btn-copy" class="btn btn-primary" type="button">\u590D\u5236\u5730\u5740</button>
          <button id="sidebar-toggle" class="btn only-mobile" type="button" aria-expanded="false" aria-controls="sidebar-more">\u66F4\u591A \u25BE</button>
        </div>
      </div>
      <div id="sidebar-more" class="sidebar-more">
        <div class="field">
          <label class="label" for="domain">\u57DF\u540D</label>
          <select id="domain" class="input"></select>
        </div>
        <button id="btn-random" class="btn btn-primary btn-block" type="button">\u968F\u673A\u751F\u6210</button>
        ${customBlock}
        <div class="btn-row">
          <button id="btn-refresh" class="btn" type="button">\u5237\u65B0</button>
          <button id="btn-clear" class="btn btn-danger" type="button">\u6E05\u7A7A</button>
        </div>
        ${tsBlock}
        <p class="note meta-info">\u90AE\u4EF6\u4FDD\u7559 ${cfg.retentionHours} \u5C0F\u65F6 \xB7 \u6BCF\u4E2A\u5730\u5740\u6700\u591A ${cfg.maxPerAddress} \u5C01 \xB7 \u53EA\u6536\u4E0D\u53D1</p>
      </div>
    </aside>

    <main class="main panel">
      <div class="main-head">
        <h2>\u6536\u4EF6\u7BB1 <span id="count" class="count">0</span></h2>
        <div class="main-head-right">
          <span id="status" class="status">\u51C6\u5907\u4E2D\u2026</span>
          <button id="btn-refresh-inbox" class="btn btn-sm btn-refresh" type="button" title="\u7ACB\u5373\u5237\u65B0\u6536\u4EF6\u7BB1"><span class="refresh-icon" aria-hidden="true">\u21BB</span>\u5237\u65B0</button>
        </div>
      </div>
      <div id="notice" class="notice" hidden></div>
      <ul id="inbox" class="inbox"></ul>
      <div id="empty" class="empty">
        <p>\u8FD8\u6CA1\u6709\u90AE\u4EF6\u3002</p>
        <p class="note">\u628A\u5DE6\u4FA7\u5730\u5740\u586B\u5230\u9700\u8981\u9A8C\u8BC1\u7684\u7F51\u7AD9\uFF0C\u65B0\u90AE\u4EF6\u4F1A\u81EA\u52A8\u51FA\u73B0\u5728\u8FD9\u91CC\uFF08\u6BCF 10 \u79D2\u5237\u65B0\u4E00\u6B21\uFF09\u3002</p>
      </div>
    </main>
  </div>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script src="/assets/app.js?v=${ASSET_VERSION}" defer><\/script>
</body>
</html>`;
}
__name(renderIndex, "renderIndex");
function renderAdmin(nonce) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex, nofollow">
<title>\u7BA1\u7406\u540E\u53F0</title>
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/assets/style.css?v=${ASSET_VERSION}">
<script nonce="${nonce}">${THEME_BOOT}<\/script>
</head>
<body class="admin">
<div class="bg-layer bg-default" aria-hidden="true"></div>
<div class="shell">
  <header class="site-header panel">
    <div class="brand"><h1 class="site-name">\u7BA1\u7406\u540E\u53F0</h1><p class="site-subtitle">\u7AD9\u70B9\u8BBE\u7F6E \xB7 \u57DF\u540D \xB7 \u80CC\u666F \xB7 \u4EBA\u673A\u9A8C\u8BC1</p></div>
    <div class="btn-row">
      <button id="theme-toggle" class="btn btn-icon" type="button" title="\u4E3B\u9898\uFF1A\u8DDF\u968F\u7CFB\u7EDF" aria-label="\u5207\u6362\u4E3B\u9898">\u25D0</button>
      <button id="btn-logout" class="btn" type="button" hidden>\u9000\u51FA\u767B\u5F55</button>
    </div>
  </header>
  <main id="admin-root" class="admin-root"><div class="panel pad">\u52A0\u8F7D\u4E2D\u2026</div></main>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script src="/assets/admin.js?v=${ASSET_VERSION}" defer><\/script>
</body>
</html>`;
}
__name(renderAdmin, "renderAdmin");

// src/index.ts
var BASE_SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "strict-transport-security": "max-age=31536000"
};
function withSecurity(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(BASE_SECURITY_HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}
__name(withSecurity, "withSecurity");
function html(body, csp, extra = {}) {
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": csp,
      "x-frame-options": "DENY",
      ...extra
    }
  });
}
__name(html, "html");
function asset(body, type, url) {
  const versioned = url.searchParams.has("v");
  return new Response(body, {
    headers: {
      "content-type": `${type}; charset=utf-8`,
      "cache-control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300"
    }
  });
}
__name(asset, "asset");
async function route(req, env) {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;
  if (p.startsWith("/api/")) return handleApi(req, env, url);
  if (p.startsWith("/admin/api/")) return handleAdminApi(req, env, url);
  if (m === "GET" || m === "HEAD") {
    switch (p) {
      case "/": {
        const settings = await loadSettings(env);
        const cfg = await publicConfig(env, req, settings);
        const nonce = randomId(16);
        return html(renderIndex(cfg, nonce), pageCsp(nonce, turnstileState(env, settings).active));
      }
      case "/admin":
      case "/admin/": {
        const nonce = randomId(16);
        return html(renderAdmin(nonce), pageCsp(nonce, false, " blob:"), { "x-robots-tag": "noindex, nofollow" });
      }
      case "/assets/app.js":
        return asset(APP_JS, "text/javascript", url);
      case "/assets/admin.js":
        return asset(ADMIN_JS, "text/javascript", url);
      case "/assets/style.css":
        return asset(STYLE_CSS, "text/css", url);
      case "/background.webp":
        return serveBackground(req, env, url);
      case "/robots.txt":
        return new Response("User-agent: *\nDisallow: /api/\nDisallow: /admin\n", { headers: { "content-type": "text/plain" } });
      case "/favicon.ico":
        return new Response(null, { status: 204 });
    }
  }
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}
__name(route, "route");
var index_default = {
  async fetch(req, env) {
    try {
      return withSecurity(await route(req, env));
    } catch (e) {
      return withSecurity(errorResponse(e));
    }
  },
  async email(message, env) {
    await handleEmail(message, env);
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(cleanup(env));
  }
};
export {
  index_default as default
};
