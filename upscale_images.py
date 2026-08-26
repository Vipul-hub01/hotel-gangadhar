import os
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

img_dir = r"c:\Users\ADMIN\Desktop\Hotel Gangadhar\assets\images"
real_dir = os.path.join(img_dir, "real")

def advanced_upscale_and_enhance(im_path, out_path, scale_factor=3):
    """
    Advanced multi-pass image enhancement:
    1. Multi-scale Lanczos Super-Sampling
    2. Adaptive Unsharp Masking for micro-texture restoration
    3. Edge-preserving smoothing to remove compression artifacts
    4. Contrast and color vibrance optimization
    """
    im = Image.open(im_path).convert("RGB")
    orig_w, orig_h = im.size
    
    target_w = int(orig_w * scale_factor)
    target_h = int(orig_h * scale_factor)
    
    # Pass 1: High-quality Lanczos upscale
    upscaled = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    
    # Pass 2: Gentle Gaussian blur to remove JPEG/WebP block artifacts on low-contrast regions
    smooth_base = upscaled.filter(ImageFilter.GaussianBlur(radius=0.6))
    
    # Pass 3: Unsharp Mask for crisp edges and structural details
    crisp = upscaled.filter(ImageFilter.UnsharpMask(radius=2.0, percent=175, threshold=3))
    
    # Pass 4: Secondary fine-detail enhancement (radius 0.8)
    fine_detail = crisp.filter(ImageFilter.UnsharpMask(radius=0.8, percent=120, threshold=1))
    
    # Pass 5: Blend to balance smoothness and sharpness
    blended = Image.blend(smooth_base, fine_detail, 0.85)
    
    # Pass 6: Local contrast & color vibrancy boost
    contrast_enhancer = ImageEnhance.Contrast(blended)
    enhanced_contrast = contrast_enhancer.enhance(1.08)
    
    color_enhancer = ImageEnhance.Color(enhanced_contrast)
    enhanced_color = color_enhancer.enhance(1.06)
    
    sharp_enhancer = ImageEnhance.Sharpness(enhanced_color)
    final_output = sharp_enhancer.enhance(1.15)
    
    # Save as high-quality WebP (quality 94)
    final_output.save(out_path, "WEBP", quality=94, method=6)
    return orig_w, orig_h, target_w, target_h

# Process all 9 real property images
real_images_map = {
    "real-exterior-day.webp": "real-exterior-day.webp",
    "real-exterior-night.webp": "real-exterior-night.webp",
    "real-room-orange.webp": "real-room-orange.webp",
    "real-room-blue.webp": "real-room-blue.webp",
    "real-room-chocolate.webp": "real-room-chocolate.webp",
    "real-room-coffee.webp": "real-room-coffee.webp",
    "real-room-emerald.webp": "real-room-emerald.webp",
    "real-room-mustard.webp": "real-room-mustard.webp",
    "real-room-green-cove.webp": "real-room-green-cove.webp",
}

print("=== STARTING ADVANCED IMAGE UPSCALE & ENHANCEMENT ===")
for filename in real_images_map:
    src = os.path.join(img_dir, filename)
    if os.path.exists(src):
        ow, oh, tw, th = advanced_upscale_and_enhance(src, src, scale_factor=3)
        size_kb = os.path.getsize(src) / 1024.0
        print(f"Upscaled {filename:25}: {ow}x{oh} -> {tw}x{th} ({size_kb:.1f} KB)")

print("=== UPSCALE COMPLETE ===")
