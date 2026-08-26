import os
import shutil
from PIL import Image, ImageEnhance, ImageFilter

workspace_dir = r"c:\Users\ADMIN\Desktop\Hotel Gangadhar"
raw_dir = os.path.join(workspace_dir, "assets", "images", "real")
img_dir = os.path.join(workspace_dir, "assets", "images")
frames_dir = os.path.join(workspace_dir, "assets", "frames")

os.makedirs(img_dir, exist_ok=True)
os.makedirs(frames_dir, exist_ok=True)

# 6 Clean Chapters (Zero Rafting):
# Ch 1: Real Day Exterior
# Ch 2: Real AC Designer Suite
# Ch 3: Real Non-AC Valley View Room
# Ch 4: Fresh Himachali Meals
# Ch 5: Scenic Chamba Mountain Valley & Pine Ridges
# Ch 6: Real Night Exterior with Festive Illumination

chapter_sources = [
    os.path.join(img_dir, "real-exterior-day.webp"),
    os.path.join(img_dir, "real-room-orange.webp"),
    os.path.join(img_dir, "real-room-coffee.webp"),
    os.path.join(img_dir, "himachali-dining.jpg"),
    os.path.join(img_dir, "chamba-valley.jpg"),
    os.path.join(img_dir, "real-exterior-night.webp"),
]

FRAME_WIDTH = 1360
FRAME_HEIGHT = 765

def prepare_canvas_image(img_path):
    im = Image.open(img_path).convert("RGB")
    src_w, src_h = im.size
    target_aspect = FRAME_WIDTH / FRAME_HEIGHT
    img_aspect = src_w / src_h
    
    if abs(img_aspect - target_aspect) < 0.15:
        scale = max(FRAME_WIDTH / src_w, FRAME_HEIGHT / src_h)
        new_w = int(src_w * scale)
        new_h = int(src_h * scale)
        resized = im.resize((new_w, new_h), Image.Resampling.LANCZOS)
        left = (new_w - FRAME_WIDTH) // 2
        top = (new_h - FRAME_HEIGHT) // 2
        return resized.crop((left, top, left + FRAME_WIDTH, top + FRAME_HEIGHT))
    else:
        bg = im.resize((FRAME_WIDTH, FRAME_HEIGHT), Image.Resampling.BILINEAR)
        bg = bg.filter(ImageFilter.GaussianBlur(radius=25))
        enhancer = ImageEnhance.Brightness(bg)
        bg = enhancer.enhance(0.4)
        
        fg_scale = FRAME_HEIGHT / src_h
        fg_w = int(src_w * fg_scale)
        fg_h = FRAME_HEIGHT
        fg = im.resize((fg_w, fg_h), Image.Resampling.LANCZOS)
        
        offset_x = (FRAME_WIDTH - fg_w) // 2
        bg.paste(fg, (offset_x, 0))
        return bg

FRAMES_PER_CHAPTER = 15
TOTAL_FRAMES = len(chapter_sources) * FRAMES_PER_CHAPTER  # 90 frames

print("Preparing 6 base chapter frames...")
loaded_imgs = [prepare_canvas_image(p) for p in chapter_sources]

print(f"Generating {TOTAL_FRAMES} frames...")
frame_count = 0

for ch_idx in range(len(chapter_sources)):
    curr_img = loaded_imgs[ch_idx]
    next_img = loaded_imgs[(ch_idx + 1) % len(chapter_sources)]
    
    for f in range(FRAMES_PER_CHAPTER):
        progress = f / float(FRAMES_PER_CHAPTER)
        zoom_factor = 1.0 + (progress * 0.05)
        new_w = int(FRAME_WIDTH * zoom_factor)
        new_h = int(FRAME_HEIGHT * zoom_factor)
        
        zoomed = curr_img.resize((new_w, new_h), Image.Resampling.BILINEAR)
        left = (new_w - FRAME_WIDTH) // 2
        top = (new_h - FRAME_HEIGHT) // 2
        crop_curr = zoomed.crop((left, top, left + FRAME_WIDTH, top + FRAME_HEIGHT))
        
        if f >= (FRAMES_PER_CHAPTER - 4) and ch_idx < (len(chapter_sources) - 1):
            blend_weight = (f - (FRAMES_PER_CHAPTER - 4) + 1) / 5.0
            next_zoomed = next_img.resize((int(FRAME_WIDTH * 1.03), int(FRAME_HEIGHT * 1.03)), Image.Resampling.BILINEAR)
            n_left = (next_zoomed.width - FRAME_WIDTH) // 2
            n_top = (next_zoomed.height - FRAME_HEIGHT) // 2
            crop_next = next_zoomed.crop((n_left, n_top, n_left + FRAME_WIDTH, n_top + FRAME_HEIGHT))
            final_frame = Image.blend(crop_curr, crop_next, blend_weight)
        else:
            final_frame = crop_curr
            
        frame_filename = f"frame_{frame_count + 1:03d}.webp"
        frame_path = os.path.join(frames_dir, frame_filename)
        final_frame.save(frame_path, "WEBP", quality=84, method=4)
        frame_count += 1

print(f"Successfully generated {frame_count} frames without river rafting!")
