import os
import glob
import shutil
from PIL import Image, ImageEnhance, ImageFilter

artifact_dir = r"C:\Users\ADMIN\.gemini\antigravity-ide\brain\dfc36b1b-93dc-4746-9260-f9eb72a9fd39"
workspace_dir = r"c:\Users\ADMIN\Desktop\Hotel Gangadhar"
img_dir = os.path.join(workspace_dir, "assets", "images")
frames_dir = os.path.join(workspace_dir, "assets", "frames")

os.makedirs(img_dir, exist_ok=True)
os.makedirs(frames_dir, exist_ok=True)

# Master mappings
image_mappings = {
    "gangadhar_hero_exterior": "hero-exterior.jpg",
    "gangadhar_lobby_lounge": "lobby-lounge.jpg",
    "gangadhar_mountain_suite": "mountain-suite.jpg",
    "gangadhar_dining_food": "himachali-dining.jpg",
    "gangadhar_river_rafting": "river-rafting.jpg",
    "gangadhar_night_starlit": "night-bonfire.jpg",
    "gangadhar_family_suite": "family-suite.jpg",
    "gangadhar_chamba_valley": "chamba-valley.jpg",
}

copied_files = {}

for prefix, dest_name in image_mappings.items():
    matches = glob.glob(os.path.join(artifact_dir, f"{prefix}*"))
    if matches:
        src = matches[0]
        dst = os.path.join(img_dir, dest_name)
        shutil.copy2(src, dst)
        copied_files[dest_name] = dst
        print(f"Copied {prefix} -> {dest_name}")

# Now let's create the 6 key chapters for the scroll sequence
chapters = [
    "hero-exterior.jpg",    # Ch 1: Arrival
    "lobby-lounge.jpg",     # Ch 2: Lobby
    "mountain-suite.jpg",   # Ch 3: Suite & Balcony
    "himachali-dining.jpg", # Ch 4: Cuisine
    "river-rafting.jpg",    # Ch 5: Rafting
    "night-bonfire.jpg",    # Ch 6: Night & Bonfire
]

FRAME_WIDTH = 1360
FRAME_HEIGHT = 765
FRAMES_PER_CHAPTER = 15
TOTAL_FRAMES = len(chapters) * FRAMES_PER_CHAPTER  # 90 frames

print(f"Generating {TOTAL_FRAMES} cinematic frames...")

# Load and prepare base images
loaded_imgs = []
for filename in chapters:
    path = os.path.join(img_dir, filename)
    im = Image.open(path).convert("RGB")
    im = im.resize((FRAME_WIDTH, FRAME_HEIGHT), Image.Resampling.LANCZOS)
    loaded_imgs.append(im)

frame_count = 0

for ch_idx in range(len(chapters)):
    curr_img = loaded_imgs[ch_idx]
    next_img = loaded_imgs[(ch_idx + 1) % len(chapters)]
    
    for f in range(FRAMES_PER_CHAPTER):
        progress = f / float(FRAMES_PER_CHAPTER)  # 0.0 to 0.933
        
        # Subtle camera motion (slight zoom 1.0 -> 1.06 and subtle pan)
        zoom_factor = 1.0 + (progress * 0.06)
        new_w = int(FRAME_WIDTH * zoom_factor)
        new_h = int(FRAME_HEIGHT * zoom_factor)
        
        zoomed = curr_img.resize((new_w, new_h), Image.Resampling.BILINEAR)
        # Crop center
        left = (new_w - FRAME_WIDTH) // 2
        top = (new_h - FRAME_HEIGHT) // 2
        crop_curr = zoomed.crop((left, top, left + FRAME_WIDTH, top + FRAME_HEIGHT))
        
        # In the last 4 frames of a chapter, start smooth cross-dissolve to the next scene
        if f >= (FRAMES_PER_CHAPTER - 4) and ch_idx < (len(chapters) - 1):
            blend_weight = (f - (FRAMES_PER_CHAPTER - 4) + 1) / 5.0  # 0.2, 0.4, 0.6, 0.8
            # Next image subtle start scale
            next_zoomed = next_img.resize((int(FRAME_WIDTH * 1.04), int(FRAME_HEIGHT * 1.04)), Image.Resampling.BILINEAR)
            n_left = (next_zoomed.width - FRAME_WIDTH) // 2
            n_top = (next_zoomed.height - FRAME_HEIGHT) // 2
            crop_next = next_zoomed.crop((n_left, n_top, n_left + FRAME_WIDTH, n_top + FRAME_HEIGHT))
            final_frame = Image.blend(crop_curr, crop_next, blend_weight)
        else:
            final_frame = crop_curr
            
        frame_filename = f"frame_{frame_count + 1:03d}.webp"
        frame_path = os.path.join(frames_dir, frame_filename)
        final_frame.save(frame_path, "WEBP", quality=82, method=4)
        frame_count += 1

print(f"Successfully generated {frame_count} frames in {frames_dir}")
