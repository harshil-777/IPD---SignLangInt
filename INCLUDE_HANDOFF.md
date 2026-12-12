# SLI • INCLUDE dataset handoff

You are preparing **part 02** on your PC. Harshil has part 01. The goal is one set of compatible NumPy features for one final model. Keep the videos on your PC. Send the inventory first, then the feature package privately.

**What you can do today** — complete steps 1–3. The current repository has a webcam collector and a legacy trainer. It does not yet have the shared INCLUDE video importer, split assignment or training-only augmentation command. Steps 4–7 define the agreed processing and delivery requirements. Wait for the shared tools and split file before processing. Running the old training script could change the existing model and mix evaluation recordings into training.

## 1. Get the same checkout

Use Windows PowerShell with Git, Git LFS and Python 3.12 installed. For a fresh checkout, open PowerShell in the parent directory where you want the project.

```powershell
git lfs install
git clone --branch main https://github.com/harshil-777/IPD---SignLangInt.git SLI
Set-Location .\SLI
git lfs pull
git rev-parse HEAD
```

If you already have a checkout, keep your work and use a separate clean clone if needed. Compare the commit ID with Harshil's before extraction. Use the same revision of the processing tools on both PCs.

## 2. Put the videos here

The project root is the directory containing `requirements.txt`, `hand_landmarker.task`, `tools` and `web`. For example, if the clone is at `D:\SLI`, create **`D:\SLI\INCLUDE_SET`**.

```powershell
New-Item -ItemType Directory -Force -Path .\INCLUDE_SET
Get-Location
```

Extract the archives and place each **category folder directly under INCLUDE_SET**. Keep the original category, numbered sign folder and filename. The following placeholders show the layout.

```text
SLI/
├── INCLUDE_SET/
│   ├── <category>/
│   │   ├── <number>. <word>/
│   │   │   ├── <original filename>.MOV
│   │   │   └── <original filename>.MP4
│   │   └── <number>. <another word>/
│   └── <another category>/
├── hand_landmarker.task
├── requirements.txt
├── sign_language/
├── tools/
└── web/
```

Avoid an extra nesting level such as `INCLUDE_SET/INCLUDE_SET/` or `INCLUDE_SET/part_02/`. Leave files under `Extra` in place and flag them for review. Never flatten folders, rename clips, overwrite same-named files, or use folder numbers as class IDs. Keep data out of `dyna_2`, `dynamic_dataset`, `web/public` and Git.

Harshil already has 1,403 clips in Adjectives, Jobs, Means_of_Transportation and People. Inventory any overlapping folders too. One PC may have clips missing from the other.

## 3. Send the inventory first

From the project root, run this once after extracting all archives. Hashing large videos can take a while. The script reads videos without changing them and writes a CSV with relative paths.

```powershell
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath .\INCLUDE_SET).Path
$clips = @(Get-ChildItem -LiteralPath $root -Recurse -File |
    Where-Object { $_.Extension -in '.mov','.mp4','.avi','.mkv','.m4v','.webm' })
if (!$clips.Count) { throw 'No videos found. Check the extracted folders.' }
$inventory = foreach ($clip in $clips) {
    $relative = $clip.FullName.Substring($root.Length + 1).Replace('\','/')
    $parts = $relative.Split('/')
    [pscustomobject]@{
        part = '02'
        relative_path = $relative
        category = $parts[0]
        word_folder = $parts[1]
        review_path = ($parts.Length -ne 3)
        bytes = $clip.Length
        sha256 = (Get-FileHash -LiteralPath $clip.FullName -Algorithm SHA256).Hash
    }
}
$inventory | Export-Csv .\include_part_02.csv -NoTypeInformation -Encoding UTF8
$inventory | Group-Object category | Format-Table Count,Name
$inventory | Where-Object { $_.review_path -or $_.bytes -eq 0 }
$inventory | Group-Object sha256 | Where-Object Count -gt 1
git rev-parse HEAD
Get-FileHash .\hand_landmarker.task -Algorithm SHA256
```

Send **include_part_02.csv**, the Git commit ID, the hand model hash and any warnings to Harshil. Mention any video formats outside the list. Keep duplicates until the combined inventory has been reviewed. Do not send credentials, .env, model weights or raw footage.

## 4. Agree on one split and vocabulary

Harshil combines both inventories, checks duplicate hashes and near-duplicates, and matches paths against [AI4Bharat's official metadata](https://huggingface.co/datasets/ai4bharat/INCLUDE). He sends both PCs the same `splits.csv`, `vocabulary.json`, preprocessing settings and processing tools. Store the split file in `data/splits/`. Assign one owner to each class for augmentation. If both PCs have part of a class, pool its original features first.

- Preserve the official INCLUDE test partition. Reserve about 15% of the official training recordings for validation. Keep signer groups together wherever the metadata permits. Record any conflict with the official split. A recording-based split cannot establish performance on unseen signers.
- Keep each source recording and all derivatives in one partition. Quarantine unmatched clips and unresolved labels. Never guess a signer from a filename.
- Use INCLUDE only for ATTACK, CAR, DAUGHTER, HOUSE, MAN, MARKET and CYCLE (Bicycle). Keep BIKE separate. Harshil handles the remaining existing classes. Flag any missing replacement or disputed sign before merging.
- A shared random seed alone cannot coordinate two separate splits. Use the actual assignments in `splits.csv`.

## 5. Extract original features

Once the shared tools arrive, run their documented commands from the root on a small pilot first. Compare the same reference clip on both computers before a full run. No API key, webcam or website is needed for offline extraction.

1. Record the source hash, dimensions, frame times, orientation, signer ID if known, label, split and tool version. Decode each source once. Flag unreadable clips or missing hands.
2. Mirror exactly once to match live capture. Use the same hand model and preprocessing on both PCs. Preserve raw hand landmarks, handedness, timestamps, presence masks and any pose landmarks separately for reprocessing.
3. Use the shared timing, aspect correction, smoothing and trimming rules. Retain meaningful holds. Inspect long clips before forcing them into the initial 30-frame window.
4. Save each model input as a finite **float32 NumPy array of shape (30, 146)**. Each frame contains right hand first, then left. Each hand has 63 wrist-relative normalized coordinates and 10 joint angles. A missing hand is exactly 73 zeros. Keep pose, labels and timestamps out of the 146 features.
5. Use the original SHA-256 as a stable recording ID. Send a pilot with a few one- and two-handed clips, metadata and extraction failures for cross-PC checks before scaling up.

## 6. Augment training samples only

For each assigned class, count accepted training originals across both PCs. Generate **max(0, 1000 − training originals)** synthetic samples. For example, 14 training originals need 986 variants. Validation and test files are untouched originals and do not count toward 1,000.

- Sample parents only from the approved training list. If there are no valid training originals, report the class and skip it.
- Use mild speed changes, time warps, rotation and coordinate jitter. Preserve movement direction, meaningful holds and missing-hand masks. Recompute angles after coordinate changes. Mirror only for labels explicitly approved in the shared vocabulary. Never reverse a sign.
- Record each variant's parent hash, transformation parameters and seed. Use unique sample IDs. Keep the same output shape and dtype. Do not augment synthetic samples.
- Do not run `tools/augment_and_train_dyna2.py`, `tools/train.py` or `tools/balance_dataset.py` for this handoff. There is no local model training step.

## 7. Verify and send the feature package

```text
SLI/data/include/part_02/
├── train/<LABEL>/<sample_id>.npy
├── validation/<LABEL>/<original_id>.npy
├── test/<LABEL>/<original_id>.npy
├── manifest.csv
├── splits.csv
├── vocabulary.json
├── preprocessing.json
└── quality_report.json
```

Use relative paths. The manifest must include one row per file with its sample ID, source hash, parent ID, label, split, source path, feature path, original/synthetic flag, signer ID if known, seed and transformation. Report per-class counts, failed videos, missing landmarks and exclusions. Keep raw landmarks and original videos separately until Harshil confirms the merge.

Before sending, verify every file loads with `numpy.load(..., allow_pickle=False)`, matches the expected shape and dtype, contains only finite values and has exactly one manifest row. Check that no original or parent ID crosses splits, no held-out file is synthetic, and every class shortfall is documented.

For a large package, use 7-Zip from the project root. The commands below assume a standard Windows 7-Zip installation and create 1 GB volumes. Use a fresh archive name for each revision.

```powershell
& "$env:ProgramFiles\7-Zip\7z.exe" a -t7z -mx=1 -v1g .\include_part_02.7z .\data\include\part_02
if ($LASTEXITCODE -ne 0) { throw 'Archive creation failed' }
& "$env:ProgramFiles\7-Zip\7z.exe" t .\include_part_02.7z.001
if ($LASTEXITCODE -ne 0) { throw 'Archive verification failed' }
Get-FileHash .\include_part_02.7z.* -Algorithm SHA256 | Format-List Path,Hash
```

Send every volume and its checksum privately. Harshil should put all volumes together, verify the hashes and extract the first volume into a clean staging directory. He will merge the two parts, recheck leakage and train one model. Neither PC should overwrite the existing classifier, label encoder or datasets.

Dataset credit — [INCLUDE, Sridhar et al., AI4Bharat](https://zenodo.org/records/4010759), CC BY 4.0. Retain the source, creator attribution, license and processing notes with derived data.
