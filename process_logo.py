import os
from PIL import Image, ImageDraw

src_img = r"C:\Users\ADMIN\.gemini\antigravity-ide\brain\dfc36b1b-93dc-4746-9260-f9eb72a9fd39\hotel_gangadhar_logo_hq_1787766633464.jpg"
out_dir = r"c:\Users\ADMIN\Desktop\Hotel Gangadhar\assets\images"
os.makedirs(out_dir, exist_ok=True)

im = Image.open(src_img).convert("RGBA")
width, height = im.size

# The logo is a circle centered in the square image.
# Create a circular mask for ultra-crisp edges
mask = Image.new('L', (width, height), 0)
draw = ImageDraw.Draw(mask)
# Find outer boundary (leaving a 1% margin)
margin = int(width * 0.02)
draw.ellipse((margin, margin, width - margin, height - margin), fill=255)

# Create transparent circular image
transparent_logo = Image.new('RGBA', (width, height), (0, 0, 0, 0))
transparent_logo.paste(im, (0, 0), mask=mask)

# Trim transparent borders to square
bbox = transparent_logo.getbbox()
if bbox:
    cropped = transparent_logo.crop(bbox)
else:
    cropped = transparent_logo

# Save standard and high-res sizes
logo_1024 = cropped.resize((1024, 1024), Image.Resampling.LANCZOS)
logo_512 = cropped.resize((512, 512), Image.Resampling.LANCZOS)
logo_256 = cropped.resize((256, 256), Image.Resampling.LANCZOS)
logo_64 = cropped.resize((64, 64), Image.Resampling.LANCZOS)

logo_1024.save(os.path.join(out_dir, "logo.png"), "PNG")
logo_1024.save(os.path.join(out_dir, "logo.webp"), "WEBP", quality=95)
logo_512.save(os.path.join(out_dir, "logo-512.png"), "PNG")
logo_256.save(os.path.join(out_dir, "logo-256.png"), "PNG")
logo_64.save(os.path.join(out_dir, "favicon.png"), "PNG")

# Also save favicon in root
logo_64.save(r"c:\Users\ADMIN\Desktop\Hotel Gangadhar\favicon.png", "PNG")

print("Saved high-res logo.png, logo.webp, and favicons successfully!")
