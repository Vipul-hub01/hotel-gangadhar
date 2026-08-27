import os
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, HRFlowable, KeepTogether
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch, cm

def create_hotel_brochure():
    os.makedirs('assets/docs', exist_ok=True)
    pdf_path = 'assets/docs/Hotel_Gangadhar_Travel_Brochure.pdf'
    
    # Page setup
    doc = SimpleDocTemplate(
        pdf_path,
        pagesize=A4,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )
    
    styles = getSampleStyleSheet()
    
    # Colors
    c_primary = colors.HexColor('#0f172a') # Deep Navy
    c_gold = colors.HexColor('#d97706')    # Warm Gold
    c_gold_dark = colors.HexColor('#b45309')
    c_crimson = colors.HexColor('#c2292e') # Brand Crimson
    c_slate = colors.HexColor('#475569')
    c_light_bg = colors.HexColor('#f8fafc')
    c_card_bg = colors.HexColor('#f1f5f9')
    
    # Custom Typography Styles
    style_brand_title = ParagraphStyle(
        'BrandTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=28,
        textColor=c_crimson,
        alignment=1 # Center
    )
    
    style_subtitle = ParagraphStyle(
        'BrandSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=14,
        textColor=c_gold_dark,
        alignment=1,
        spaceAfter=8
    )
    
    style_meta = ParagraphStyle(
        'BrandMeta',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=c_slate,
        alignment=1
    )
    
    style_section_heading = ParagraphStyle(
        'SectionHeading',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=13,
        leading=17,
        textColor=c_primary,
        spaceBefore=10,
        spaceAfter=6
    )
    
    style_body = ParagraphStyle(
        'BodyTextCustom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12.5,
        textColor=colors.HexColor('#334155')
    )
    
    style_cell_title = ParagraphStyle(
        'CellTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=c_primary
    )
    
    style_cell_body = ParagraphStyle(
        'CellBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=c_slate
    )
    
    style_price = ParagraphStyle(
        'PriceStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=14,
        textColor=c_crimson,
        alignment=2 # Right
    )
    
    elements = []
    
    # --- HEADER SECTION ---
    logo_path = 'assets/images/logo.png'
    if os.path.exists(logo_path):
        header_table_data = [
            [
                Image(logo_path, width=1.1*inch, height=1.1*inch),
                [
                    Paragraph("HOTEL GANGADHAR", style_brand_title),
                    Paragraph("AUTHENTIC HIMALAYAN HOSPITALITY & SCENIC RETREAT", style_subtitle),
                    Paragraph("<b>Location:</b> Chamba - Pathankot Rd, Tadoli, Udaipur Khas, Himachal Pradesh 176314", style_meta),
                    Paragraph("<b>Phone / WhatsApp:</b> +91 78076 74622 | <b>Rating:</b> 4.9 ★ (99+ Verified Reviews)", style_meta),
                ]
            ]
        ]
        header_table = Table(header_table_data, colWidths=[1.3*inch, 5.8*inch])
        header_table.setStyle(TableStyle([
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('ALIGN', (0,0), (0,0), 'CENTER'),
        ]))
        elements.append(header_table)
    else:
        elements.append(Paragraph("HOTEL GANGADHAR", style_brand_title))
        elements.append(Paragraph("AUTHENTIC HIMALAYAN HOSPITALITY & SCENIC RETREAT", style_subtitle))
    
    elements.append(Spacer(1, 6))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=c_gold, spaceAfter=8))
    
    # --- PROPERTY OVERVIEW ---
    intro_p = Paragraph(
        "Welcome to <b>Hotel Gangadhar</b>, a 4-story highway hotel in Tadoli along the scenic Chamba - Pathankot route. Offering 10 impeccably clean mountain-facing rooms, delicious homestyle Pahadi dining, 24/7 hot running water, and hassle-free private on-site parking directly off the main highway.",
        style_body
    )
    elements.append(intro_p)
    elements.append(Spacer(1, 8))
    
    # --- ROOM CATEGORIES & TARIFFS ---
    elements.append(Paragraph("🛏️ ROOM CATEGORIES & TARIFFS", style_section_heading))
    
    room_data = [
        [
            Paragraph("<b>Room Category</b>", style_cell_title),
            Paragraph("<b>Features & Inclusions</b>", style_cell_title),
            Paragraph("<b>Nightly Tariff</b>", style_cell_title)
        ],
        [
            Paragraph("<b>AC Luxury Mountain Room</b><br/><font color='#64748b'>Hot & Cold Climate Control</font>", style_cell_title),
            Paragraph("• Split Air Conditioning (Heating in Winter, Cooling in Summer)<br/>• King Double Bed with Warm Luxury Quilts & Linens<br/>• Attached Modern Bathroom with 24/7 Hot Running Water<br/>• Smart LED TV, High-Speed Wi-Fi & Large Panoramic Window", style_cell_body),
            Paragraph("<b>₹2,200</b><br/><font size='7' color='#64748b'>per night + taxes</font>", style_price)
        ],
        [
            Paragraph("<b>Non-AC Scenic Room</b><br/><font color='#64748b'>Naturally Cool Alpine Breeze</font>", style_cell_title),
            Paragraph("• Fresh Mountain Air Ventilation & Ceiling Fan<br/>• Comfortable Double Bed with Clean Linens & Warm Blankets<br/>• Attached Bathroom with Dedicated Hot Water Geyser<br/>• Smart LED TV, High-Speed Wi-Fi & Terraced Valley View", style_cell_body),
            Paragraph("<b>₹1,200</b><br/><font size='7' color='#64748b'>per night + taxes</font>", style_price)
        ]
    ]
    
    room_table = Table(room_data, colWidths=[2.2*inch, 3.8*inch, 1.2*inch])
    room_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_card_bg),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    elements.append(room_table)
    elements.append(Spacer(1, 10))
    
    # --- HOTEL AMENITIES GRID ---
    elements.append(Paragraph("✨ KEY PROPERTY AMENITIES", style_section_heading))
    
    amenities_data = [
        [
            Paragraph("<b>🚗 Free On-Site Parking</b><br/>Spacious drive-in parking directly off the main highway for cars, SUVs & bikes.", style_cell_body),
            Paragraph("<b>🚿 24/7 Hot Running Water</b><br/>Dedicated instant water geysers in every attached bathroom for hot showers.", style_cell_body),
        ],
        [
            Paragraph("<b>📶 Free High-Speed Wi-Fi</b><br/>Reliable connectivity across all rooms, reception, and dining lounge areas.", style_cell_body),
            Paragraph("<b>🍲 In-House Himachali Restaurant</b><br/>Freshly cooked North Indian & authentic Pahadi dishes, breakfast, and tea.", style_cell_body),
        ],
        [
            Paragraph("<b>🏔️ Valley & Terraced Views</b><br/>Unobstructed scenic vistas of lush green hills and snow-capped Himalayan peaks.", style_cell_body),
            Paragraph("<b>💼 24/7 Front Desk & Travel Desk</b><br/>Warm hospitality, luggage assistance, and local taxi booking to Khajjiar.", style_cell_body),
        ]
    ]
    
    amenities_table = Table(amenities_data, colWidths=[3.6*inch, 3.6*inch])
    amenities_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_light_bg),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    elements.append(amenities_table)
    elements.append(Spacer(1, 10))
    
    # --- REGIONAL SIGHTSEEING & DISTANCES ---
    elements.append(Paragraph("🗺️ REGIONAL SIGHTSEEING & TRAVEL DISTANCES", style_section_heading))
    
    travel_data = [
        [
            Paragraph("<b>Destination</b>", style_cell_title),
            Paragraph("<b>Distance / Drive Time</b>", style_cell_title),
            Paragraph("<b>Key Attractions & Highlights</b>", style_cell_title)
        ],
        [
            Paragraph("<b>Khajjiar (Mini Switzerland)</b>", style_cell_title),
            Paragraph("24 KM • ~45 mins", style_cell_body),
            Paragraph("Lush green saucer-shaped meadow, cedar forests, floating island, horse riding.", style_cell_body)
        ],
        [
            Paragraph("<b>Chamba Town Chowk & Temples</b>", style_cell_title),
            Paragraph("10 KM • ~15 mins", style_cell_body),
            Paragraph("Historic Chaugan ground, 10th-century Laxmi Narayan Temple, Bhuri Singh Museum.", style_cell_body)
        ],
        [
            Paragraph("<b>Chamera Lake (Ravi River)</b>", style_cell_title),
            Paragraph("35 KM • ~1 hour", style_cell_body),
            Paragraph("Stunning turquoise water reservoir, scenic mountain backdrop, speed boating.", style_cell_body)
        ],
        [
            Paragraph("<b>Dalhousie Hill Station</b>", style_cell_title),
            Paragraph("52 KM • ~1.5 hours", style_cell_body),
            Paragraph("Colonial architecture, Dainkund Peak, Subhash Baoli, Mall Road shopping.", style_cell_body)
        ],
        [
            Paragraph("<b>Pathankot Railway Station</b>", style_cell_title),
            Paragraph("110 KM • ~3.5 hours", style_cell_body),
            Paragraph("Major broad-gauge railhead connecting Delhi, Punjab, and Jammu.", style_cell_body)
        ]
    ]
    
    travel_table = Table(travel_data, colWidths=[2.2*inch, 1.4*inch, 3.6*inch])
    travel_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_card_bg),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 4.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4.5),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    elements.append(travel_table)
    elements.append(Spacer(1, 10))
    
    # --- FOOTER & CONTACT CARD ---
    footer_data = [
        [
            [
                Paragraph("<b>HOW TO BOOK DIRECTLY:</b>", style_cell_title),
                Paragraph("• <b>Direct Phone:</b> +91 78076 74622 (Best Rates Guaranteed)", style_cell_body),
                Paragraph("• <b>WhatsApp:</b> +91 78076 74622 (Instant 24/7 Availability & Photos)", style_cell_body),
                Paragraph("• <b>Online Portals:</b> Booking.com | Agoda | Google Maps | Justdial", style_cell_body),
                Paragraph("• <b>Instagram:</b> @hotel_gangadhar", style_cell_body)
            ],
            [
                Paragraph("<b>HOTEL GANGADHAR</b>", ParagraphStyle('FBrand', fontName='Helvetica-Bold', fontSize=10, textColor=c_crimson)),
                Paragraph("Tadoli, Udaipur Khas, Chamba-Pathankot Rd, HP 176314", style_cell_body),
                Paragraph("<i>Google Verified Rating: 4.9 / 5.0 (99+ Reviews)</i>", ParagraphStyle('FRev', fontName='Helvetica-Oblique', fontSize=8, textColor=c_gold_dark)),
                Paragraph("© 2026 Hotel Gangadhar. All rights reserved.", ParagraphStyle('FCopy', fontName='Helvetica', fontSize=7.5, textColor=c_slate))
            ]
        ]
    ]
    footer_table = Table(footer_data, colWidths=[4.2*inch, 3.0*inch])
    footer_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_card_bg),
        ('BOX', (0,0), (-1,-1), 1, c_gold),
        ('TOPPADDING', (0,0), (-1,-1), 8),
        ('BOTTOMPADDING', (0,0), (-1,-1), 8),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
    ]))
    elements.append(footer_table)
    
    # Build Document
    doc.build(elements)
    print(f"Successfully generated PDF: {pdf_path} ({os.path.getsize(pdf_path)} bytes)")

if __name__ == '__main__':
    create_hotel_brochure()
