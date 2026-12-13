package com.coachingcenter.api.shop.catalog;

import java.util.ArrayList;
import java.util.List;

/**
 * CSV for the book export and import: quoted fields (with doubled quotes and line breaks inside), a byte-order mark at the start, and
 * formula guards on the way out. Fields are separated by commas; a semicolon is free text, used inside a field for several names.
 */
final class ShopBookCsv {

	static final String BOM = "﻿";

	private ShopBookCsv() {
	}

	/** The rows of a CSV text. Rows with only blank cells are dropped. */
	static List<List<String>> parse(String input) {
		String text = input.startsWith(BOM) ? input.substring(1) : input;
		List<List<String>> rows = new ArrayList<>();
		List<String> row = new ArrayList<>();
		StringBuilder field = new StringBuilder();
		boolean quoted = false;
		for (int i = 0; i < text.length(); i++) {
			char ch = text.charAt(i);
			if (quoted) {
				if (ch == '"') {
					if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
						field.append('"');
						i++;
					}
					else {
						quoted = false;
					}
				}
				else {
					field.append(ch);
				}
			}
			else if (ch == '"') {
				quoted = true;
			}
			else if (ch == ',') {
				row.add(field.toString());
				field.setLength(0);
			}
			else if (ch == '\r' || ch == '\n') {
				if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
					i++;
				}
				row.add(field.toString());
				field.setLength(0);
				rows.add(row);
				row = new ArrayList<>();
			}
			else {
				field.append(ch);
			}
		}
		if (field.length() > 0 || !row.isEmpty()) {
			row.add(field.toString());
			rows.add(row);
		}
		return rows.stream().filter(cells -> cells.stream().anyMatch(cell -> !cell.isBlank())).toList();
	}

	/** A text cell for export: a leading = + - or @ gets an apostrophe, so a spreadsheet shows it as text (the import takes it off). */
	static String guard(String value) {
		if (value == null || value.isEmpty()) {
			return "";
		}
		return "=+-@".indexOf(value.charAt(0)) >= 0 ? "'" + value : value;
	}

	/** Undoes {@link #guard} on an imported text cell. */
	static String unguard(String value) {
		if (value != null && value.length() > 1 && value.charAt(0) == '\'' && "=+-@".indexOf(value.charAt(1)) >= 0) {
			return value.substring(1);
		}
		return value;
	}

	/** One cell, quoted when it holds a comma, a quote or a line break. */
	static String cell(String value) {
		String text = value == null ? "" : value;
		if (text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r")) {
			return "\"" + text.replace("\"", "\"\"") + "\"";
		}
		return text;
	}

	/** A line of cells, ending with CRLF. */
	static String line(List<String> cells) {
		StringBuilder line = new StringBuilder();
		for (int i = 0; i < cells.size(); i++) {
			if (i > 0) {
				line.append(',');
			}
			line.append(cell(cells.get(i)));
		}
		return line.append("\r\n").toString();
	}

}
