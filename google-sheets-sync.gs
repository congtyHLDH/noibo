/**
 * ============================================================================
 * GOOGLE APPS SCRIPT — ĐỒNG BỘ BÁO CÁO TỪ WEB NỘI BỘ HOÀNG LONG ĐỨC HIẾU
 * Tự tạo & cập nhật đầy đủ các sheet tách riêng theo từng công ty con:
 * 1. ĐH - Xe rửa & DV       (AUTO Đức Hiếu)
 * 2. ĐH - Nhập Xuất Đồ CS   (AUTO Đức Hiếu)
 * 3. HS - Nhập Xuất PT      (Phụ tùng Hoàng Sơn)
 * 4. HL - Nhập Xuất & Công  (Bơm kim Hoàng Long)
 * 5. Tồn kho 3 xưởng        (Tổng Công Ty)
 * ============================================================================
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || "{}");
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var exportedAt = payload.exportedAt || new Date().toLocaleString("vi-VN");
    var rangeLabel = payload.dateRangeLabel || "Tất cả thời gian";

    writeFormattedSheet_(
      ss,
      "ĐH - Xe rửa & DV",
      "AUTO ĐỨC HIẾU — BÁO CÁO XE ĐÃ RỬA & DỊCH VỤ (751 QL18, HÀ TU)",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Dịch vụ", "Cỡ xe", "Số tiền (VNĐ)", "Biển số / Ghi chú"],
      payload.dhWashRows || [],
      [4],
      [4]
    );

    writeFormattedSheet_(
      ss,
      "ĐH - Nhập Xuất Đồ CS",
      "AUTO ĐỨC HIẾU — NHẬP / XUẤT ĐỒ CHĂM SÓC XE",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Loại phiếu", "Tên sản phẩm", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      payload.dhCareTxRows || [],
      [4, 5, 6],
      [4, 6]
    );

    writeFormattedSheet_(
      ss,
      "HS - Nhập Xuất PT",
      "PHỤ TÙNG Ô TÔ HOÀNG SƠN — NHẬP / XUẤT KHO PHỤ TÙNG (83 QL18)",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Loại phiếu", "Mã hàng", "Tên phụ tùng", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      payload.hsTxRows || [],
      [5, 6, 7],
      [5, 7]
    );

    writeFormattedSheet_(
      ss,
      "HL - Nhập Xuất & Công",
      "BƠM KIM CAO ÁP HOÀNG LONG — NHẬP / XUẤT & CÔNG SỬA CHỮA (485 VŨ VĂN HIẾU)",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Loại phiếu", "Mã hàng", "Tên linh kiện / Hạng mục", "SL / Xe", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      payload.hlTxRows || [],
      [6, 7],
      [7]
    );

    writeFormattedSheet_(
      ss,
      "Tồn kho 3 xưởng",
      "TỔNG CÔNG TY CP HOÀNG LONG ĐỨC HIẾU — TỒN KHO CẢ 3 XƯỞNG",
      "Cập nhật lúc: " + exportedAt,
      ["Kho / Công ty con", "Mã hàng", "Tên mặt hàng", "Đơn giá (VNĐ)", "Tồn kho", "Trạng thái", "Ghi chú / Dòng xe"],
      payload.allStockRows || [],
      [4, 5],
      [5]
    );

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, sheetUrl: ss.getUrl(), updatedAt: exportedAt })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function writeFormattedSheet_(ss, name, title, subtitle, headers, rows, numCols, sumCols) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clearContents();
  sheet.clearFormats();

  var colCount = headers.length;
  sheet.getRange(1, 1).setValue(title).setFontWeight("bold").setFontSize(12).setFontColor("#0A192F");
  sheet.getRange(2, 1).setValue(subtitle).setFontStyle("italic").setFontSize(10).setFontColor("#475569");

  var headerRange = sheet.getRange(3, 1, 1, colCount);
  headerRange
    .setValues([headers])
    .setBackground("#0A192F")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center");

  if (rows.length > 0) {
    var dataRange = sheet.getRange(4, 1, rows.length, colCount);
    dataRange.setValues(rows).setVerticalAlignment("middle");
    numCols.forEach(function (colIdx) {
      sheet.getRange(4, colIdx, rows.length, 1).setNumberFormat("#,##0");
    });

    var sumRowIdx = 4 + rows.length;
    var sumRow = new Array(colCount).fill("");
    sumRow[0] = "TỔNG CỘNG (" + rows.length + " dòng)";
    sheet.getRange(sumRowIdx, 1, 1, colCount)
      .setValues([sumRow])
      .setBackground("#EDF1F7")
      .setFontWeight("bold")
      .setFontColor("#0A192F");

    sumCols.forEach(function (colIdx) {
      var colLetter = columnToLetter_(colIdx);
      sheet.getRange(sumRowIdx, colIdx)
        .setFormula("=SUM(" + colLetter + "4:" + colLetter + (sumRowIdx - 1) + ")")
        .setNumberFormat("#,##0");
    });
  }

  sheet.setFrozenRows(3);
  for (var c = 1; c <= colCount; c++) {
    sheet.autoResizeColumn(c);
  }
}

function columnToLetter_(col) {
  var temp = "";
  var letter = "";
  while (col > 0) {
    temp = (col - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    col = (col - temp - 1) / 26;
  }
  return letter;
}
