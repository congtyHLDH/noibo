/**
 * =========================================================
 * HLDH Native Excel (.xlsx) & Google Sheets Exporter
 * Zero-dependency OOXML (.xlsx) generator (UTF-8 Vietnamese,
 * Navy/Gold styled headers, auto column widths, SUM formulas)
 * Opens cleanly in Microsoft Excel, Apple Numbers & Google Sheets
 * =========================================================
 */
(function (global) {
  "use strict";

  const encoder = new TextEncoder();

  // ---- CRC-32 table (IEEE 802.3) ----
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date) {
    const d = date || new Date();
    const year = Math.max(1980, d.getFullYear());
    const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  // ---- Uncompressed ZIP (STORE method 0) ----
  function buildZip(entries) {
    const now = dosDateTime(new Date());
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + name)
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // STORE
      lv.setUint16(10, now.dosTime, true);
      lv.setUint16(12, now.dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, dataBytes);

      // Central Directory Header (46 bytes + name)
      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, now.dosTime, true);
      cv.setUint16(14, now.dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      centralParts.push(central);
      offset += local.length + size;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of localParts) {
      out.set(part, pos);
      pos += part.length;
    }
    for (const part of centralParts) {
      out.set(part, pos);
      pos += part.length;
    }
    out.set(eocd, pos);
    return out;
  }

  // ---- OOXML Helpers ----
  function xmlEsc(str) {
    return String(str ?? "")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetter(idx) {
    let n = idx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function sanitizeSheetName(name, fallbackIdx) {
    const cleaned = String(name || `Sheet${fallbackIdx}`)
      .replace(/[:\\/?*\[\]]/g, " ")
      .trim()
      .slice(0, 31);
    return cleaned || `Sheet${fallbackIdx}`;
  }

  function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="11"/><color rgb="FF0A192F"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF0A192F"/><name val="Arial"/></font>
    <font><b/><sz val="13"/><color rgb="FF0A192F"/><name val="Arial"/></font>
    <font><i/><sz val="10"/><color rgb="FF475569"/><name val="Arial"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0A192F"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEDF1F7"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD8E0EC"/></left>
      <right style="thin"><color rgb="FFD8E0EC"/></right>
      <top style="thin"><color rgb="FFD8E0EC"/></top>
      <bottom style="thin"><color rgb="FFD8E0EC"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFD8E0EC"/></left>
      <right style="thin"><color rgb="FFD8E0EC"/></right>
      <top style="medium"><color rgb="FFC69528"/></top>
      <bottom style="medium"><color rgb="FF0A192F"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
  }

  function strCell(ref, val, styleIdx) {
    return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
  }

  function numCell(ref, val, styleIdx) {
    const n = Number(val);
    const safe = Number.isFinite(n) ? n : 0;
    return `<c r="${ref}" s="${styleIdx}"><v>${safe}</v></c>`;
  }

  function buildSheetXml(sheet) {
    const headers = sheet.headers || [];
    const rows = sheet.rows || [];
    const numericCols = new Set(sheet.numericCols || []);
    const sumCols = new Set(sheet.sumCols || []);
    const colCount = Math.max(1, headers.length);
    const lastCol = colLetter(colCount - 1);

    // Estimate column widths so Excel / Numbers never clips or shows ###
    const widths = headers.map((h) => Math.max(12, String(h || "").length + 5));
    for (const r of rows) {
      for (let c = 0; c < colCount; c++) {
        const raw = r[c];
        const len = numericCols.has(c)
          ? Math.max(12, Number(raw || 0).toLocaleString("en-US").length + 4)
          : String(raw ?? "").length + 4;
        if (len > widths[c]) widths[c] = Math.min(44, len);
      }
    }

    const colsXml = widths
      .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
      .join("");

    const xmlRows = [];
    const hasTitle = Boolean(sheet.title);
    let rowNum = 1;

    if (hasTitle) {
      xmlRows.push(`<row r="1" ht="24" customHeight="1">${strCell("A1", sheet.title, 5)}</row>`);
      xmlRows.push(`<row r="2" ht="18" customHeight="1">${strCell("A2", sheet.subtitle || "", 6)}</row>`);
      rowNum = 3;
    }

    const headerRowNum = rowNum;
    xmlRows.push(
      `<row r="${headerRowNum}" ht="26" customHeight="1">${headers
        .map((h, c) => strCell(`${colLetter(c)}${headerRowNum}`, h, 1))
        .join("")}</row>`
    );

    const dataStartRow = headerRowNum + 1;
    rows.forEach((row, rIdx) => {
      const rn = dataStartRow + rIdx;
      const cells = [];
      for (let c = 0; c < colCount; c++) {
        const ref = `${colLetter(c)}${rn}`;
        const val = row[c];
        if (numericCols.has(c) && val !== "" && val !== null && val !== undefined && !Number.isNaN(Number(val))) {
          cells.push(numCell(ref, Number(val), 2));
        } else {
          cells.push(strCell(ref, val ?? "", 0));
        }
      }
      xmlRows.push(`<row r="${rn}" ht="20" customHeight="1">${cells.join("")}</row>`);
    });

    const dataEndRow = dataStartRow + rows.length - 1;

    if (sumCols.size > 0 && rows.length > 0) {
      const sumRow = dataEndRow + 1;
      const cells = [];
      for (let c = 0; c < colCount; c++) {
        const col = colLetter(c);
        const ref = `${col}${sumRow}`;
        if (c === 0) {
          cells.push(strCell(ref, `TỔNG CỘNG (${rows.length} dòng)`, 3));
        } else if (sumCols.has(c)) {
          const totalVal = rows.reduce((s, r) => s + (Number(r[c]) || 0), 0);
          cells.push(`<c r="${ref}" s="4"><f>SUM(${col}${dataStartRow}:${col}${dataEndRow})</f><v>${totalVal}</v></c>`);
        } else {
          cells.push(strCell(ref, "", 3));
        }
      }
      xmlRows.push(`<row r="${sumRow}" ht="24" customHeight="1">${cells.join("")}</row>`);
    }

    const merges = hasTitle
      ? `<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>`
      : "";

    const autoFilter = `<autoFilter ref="A${headerRowNum}:${lastCol}${Math.max(headerRowNum, dataEndRow)}"/>`;

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="${headerRowNum}" topLeftCell="A${dataStartRow}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join("")}</sheetData>
  ${autoFilter}
  ${merges}
</worksheet>`;
  }

  function createWorkbookBytes(sheets) {
    const list = Array.isArray(sheets) && sheets.length > 0 ? sheets : [{ name: "Bao cao", headers: [], rows: [] }];

    const contentTypesOverrides = list
      .map(
        (_, idx) =>
          `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join("");

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const wbSheetsXml = list
      .map(
        (s, idx) =>
          `<sheet name="${xmlEsc(sanitizeSheetName(s.name, idx + 1))}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
      )
      .join("");

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${wbSheetsXml}</sheets>
</workbook>`;

    const wbRelsList = list
      .map(
        (_, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
      )
      .join("");

    const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRelsList}
  <Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const files = [
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "xl/workbook.xml", data: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", data: wbRelsXml },
      { name: "xl/styles.xml", data: buildStylesXml() },
    ];

    list.forEach((sheet, idx) => {
      files.push({
        name: `xl/worksheets/sheet${idx + 1}.xml`,
        data: buildSheetXml(sheet),
      });
    });

    return buildZip(files);
  }

  function downloadXlsx(filename, sheets) {
    const bytes = createWorkbookBytes(sheets);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toTSV(headers, rows) {
    const clean = (v) =>
      String(v ?? "")
        .replace(/\t/g, " ")
        .replace(/\r?\n/g, " ");
    return [headers.map(clean).join("\t"), ...rows.map((r) => r.map(clean).join("\t"))].join("\n");
  }

  global.HLDHExcel = {
    createWorkbookBytes,
    downloadXlsx,
    toTSV,
  };
})(window);
