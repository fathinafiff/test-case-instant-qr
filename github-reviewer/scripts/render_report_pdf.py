#!/usr/bin/env python3
import json
import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: render_report_pdf.py <report.json> <output.pdf>", file=sys.stderr)
        return 2

    input_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    output_path.parent.mkdir(parents=True, exist_ok=True)

    report = json.loads(input_path.read_text(encoding="utf-8"))
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=letter,
        rightMargin=0.62 * inch,
        leftMargin=0.62 * inch,
        topMargin=0.62 * inch,
        bottomMargin=0.62 * inch,
        title=report.get("title", "Code Analyzer Report"),
    )

    styles = build_styles()
    story = []

    story.append(Paragraph(escape(report.get("title", "Code Analyzer Report")), styles["Title"]))
    story.append(Paragraph("Local Git Commit Analysis", styles["Subtitle"]))
    story.append(Spacer(1, 0.16 * inch))

    story.append(
        table(
            [
                ["Repository", report.get("repository", "")],
                ["Since", report.get("since", "")],
                ["Generated", report.get("generatedAt", "")],
                ["Model", report.get("model", "")],
            ],
            [1.15 * inch, 5.1 * inch],
            header=False,
        )
    )
    story.append(Spacer(1, 0.18 * inch))

    hours = report.get("estimatedHours", {})
    metrics = report.get("metrics", {})
    story.append(
        table(
            [
                ["Quality Score", f"{report.get('qualityScore', 0)}/100", "Estimated Hours", f"{hours.get('low', 0)}-{hours.get('high', 0)}"],
                ["Files Reviewed", str(metrics.get("includedFilesChanged", 0)), "Confidence", str(hours.get("confidence", ""))],
            ],
            [1.35 * inch, 1.65 * inch, 1.45 * inch, 1.8 * inch],
            header=False,
            accent=True,
        )
    )
    story.append(Spacer(1, 0.24 * inch))

    section(story, "Summary", styles)
    story.append(Paragraph(escape(report.get("summary", "")), styles["Body"]))
    story.append(Spacer(1, 0.12 * inch))

    section(story, "Quality", styles)
    story.append(Paragraph(escape(report.get("qualityScoreReason", "")), styles["Body"]))
    story.append(Spacer(1, 0.12 * inch))

    section(story, "Effort Estimate", styles)
    story.append(Paragraph(escape(hours.get("reasoning", "")), styles["Body"]))
    story.append(Spacer(1, 0.12 * inch))

    section(story, "Findings", styles)
    findings = report.get("findings", [])
    if findings:
        for finding in findings:
            story.append(
                KeepTogether(
                    [
                        Paragraph(
                            f"{escape(str(finding.get('severity', 'medium')).upper())}: {escape(finding.get('title', 'Untitled finding'))}",
                            styles["FindingTitle"],
                        ),
                        Paragraph(f"<b>Evidence:</b> {escape(finding.get('evidence', ''))}", styles["Body"]),
                        Paragraph(f"<b>Recommendation:</b> {escape(finding.get('recommendation', ''))}", styles["Body"]),
                        Spacer(1, 0.1 * inch),
                    ]
                )
            )
    else:
        story.append(Paragraph("No findings returned for the selected window.", styles["Body"]))

    story.append(PageBreak())
    section(story, "Strengths", styles)
    bullet_list(story, report.get("strengths", []), styles)
    story.append(Spacer(1, 0.14 * inch))

    section(story, "Assumptions", styles)
    bullet_list(story, report.get("assumptions", []), styles)
    story.append(Spacer(1, 0.14 * inch))

    section(story, "Metrics", styles)
    metric_rows = [
        ["Included files changed", metrics.get("includedFilesChanged", 0)],
        ["Included additions", metrics.get("includedAdditions", 0)],
        ["Included deletions", metrics.get("includedDeletions", 0)],
        ["Test files changed", metrics.get("testFilesChanged", 0)],
        ["Docs files changed", metrics.get("docsFilesChanged", 0)],
        ["Code files changed", metrics.get("codeFilesChanged", 0)],
        ["Active span hours", metrics.get("cadence", {}).get("activeSpanHours", 0)],
        ["Longest commit gap hours", metrics.get("cadence", {}).get("longestGapHours", 0)],
    ]
    story.append(table(metric_rows, [2.35 * inch, 3.9 * inch], header=False))

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return 0


def build_styles():
    base = getSampleStyleSheet()
    return {
        "Title": ParagraphStyle(
            "Title",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            leading=29,
            textColor=colors.HexColor("#172033"),
            spaceAfter=4,
        ),
        "Subtitle": ParagraphStyle(
            "Subtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=10,
            leading=13,
            textColor=colors.HexColor("#526070"),
        ),
        "Section": ParagraphStyle(
            "Section",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=16,
            textColor=colors.HexColor("#172033"),
            spaceBefore=6,
            spaceAfter=7,
        ),
        "Body": ParagraphStyle(
            "Body",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor("#243044"),
            spaceAfter=5,
        ),
        "FindingTitle": ParagraphStyle(
            "FindingTitle",
            parent=base["BodyText"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=13,
            textColor=colors.HexColor("#172033"),
            spaceBefore=4,
            spaceAfter=4,
        ),
    }


def section(story, title, styles):
    story.append(Paragraph(escape(title), styles["Section"]))


def bullet_list(story, items, styles):
    if not items:
        story.append(Paragraph("None.", styles["Body"]))
        return
    for item in items:
        story.append(Paragraph(f"- {escape(str(item))}", styles["Body"]))


def table(rows, widths, header=False, accent=False):
    data = [[cell if hasattr(cell, "wrap") else str(cell) for cell in row] for row in rows]
    style = [
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.6),
        ("LEADING", (0, 0), (-1, -1), 11),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#243044")),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D7DDE6")),
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]
    if header:
        style.extend(
            [
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2F7")),
            ]
        )
    if accent:
        style.extend(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F5F8FC")),
            ]
        )
    result = Table(data, colWidths=widths, hAlign="LEFT")
    result.setStyle(TableStyle(style))
    return result


def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#6B7280"))
    canvas.drawString(doc.leftMargin, 0.36 * inch, "Code Analyzer Report")
    canvas.drawRightString(letter[0] - doc.rightMargin, 0.36 * inch, f"Page {doc.page}")
    canvas.restoreState()


def escape(value):
    text = str(value)
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\n", "<br/>")
    )


if __name__ == "__main__":
    raise SystemExit(main())
