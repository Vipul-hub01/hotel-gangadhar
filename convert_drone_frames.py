import os
from PIL import Image, ImageEnhance, ImageFilter

src_dir = r"c:\Users\ADMIN\Downloads\ezgif-6afa74e9deed5df3-jpg"
out_dir = r"c:\Users\ADMIN\Desktop\Hotel Gangadhar\assets\frames"
os.makedirs(out_dir, exist_ok=True)

files = sorted([f for f in os.listdir(src_dir) if f.lower().endswith(('.jpg', '.jpeg', '.png'))])
total_src_frames = len(files)
print(f"Found {total_src_frames} source frames.")

# Target dimension: 1600 x 900 for pristine 16:9 crispness with fast decode speed
TARGET_W = 1600
TARGET_H = 900

print(f"Processing and converting {total_src_frames} frames to high-performance WebP ({TARGET_W}x{TARGET_H})...")

for i, f in enumerate(files):
    src_path = os.path.join(src_dir, f)
    im = Image.open(src_path).convert("RGB")
    
    # Resize with high-quality Lanczos resampling
    resized = im.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    
    # Subtle color grade to enhance the rich emerald mountain greens and warm sunrise highlights
    contrast = ImageEnhance.Contrast(resized).enhance(1.05)
    color = ImageEnhance.Color(contrast).enhance(1.06)
    sharp = ImageEnhance.Sharpness(color).enhance(1.12)
    
    out_filename = f"frame_{i+1:03d}.webp"
    out_path = os.path.join(out_dir, out_filename)
    sharp.save(out_path, "WEBP", quality=84, method=4)
    
    if (i + 1) % 50 == 0 or (i + 1) == total_src_frames:
        print(f"Progress: {i+1}/{total_src_frames} frames converted.")

print(f"Successfully converted all {total_src_frames} frames into {out_dir}!")
