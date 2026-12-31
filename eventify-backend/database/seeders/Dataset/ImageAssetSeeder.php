<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Generates lightweight offline SVG artwork for the dataset and points
 * the corresponding columns (avatar, cover_image, logo, image) to them.
 *
 * Files land in storage/app/public/... so API resources can expose them
 * via asset('storage/' . $path) — no external URLs, works offline.
 */
class ImageAssetSeeder extends Seeder
{
    /** @var array<int, array{0: string, 1: string}> */
    private array $palette = [
        ['#1E2761', '#7C3AED'],
        ['#0F766E', '#22D3EE'],
        ['#B45309', '#F59E0B'],
        ['#9D174D', '#EC4899'],
        ['#1E40AF', '#60A5FA'],
        ['#065F46', '#34D399'],
        ['#7C2D12', '#FB923C'],
        ['#3F3F46', '#A1A1AA'],
        ['#4C1D95', '#A78BFA'],
        ['#831843', '#F472B6'],
    ];

    public function run(): void
    {
        $disk = Storage::disk('public');

        foreach (DB::table('users')->whereNull('deleted_at')->get(['id', 'name']) as $user) {
            $id = (int) $user->id;
            $name = (string) $user->name;

            $avatar = "avatars/users/{$id}.svg";
            $disk->put($avatar, $this->avatarSvg($name, $id));

            $cover = "covers/users/{$id}.svg";
            $disk->put($cover, $this->coverSvg($name, $id));

            DB::table('users')->where('id', $id)->update([
                'avatar' => $avatar,
                'cover_image' => $cover,
            ]);
        }

        foreach (DB::table('organizations')->whereNull('deleted_at')->get(['id', 'name']) as $org) {
            $id = (int) $org->id;
            $path = "logos/organizations/{$id}.svg";
            $disk->put($path, $this->logoSvg((string) $org->name, $id));
            DB::table('organizations')->where('id', $id)->update(['logo' => $path]);
        }

        foreach (DB::table('events')->whereNull('deleted_at')->get(['id', 'title']) as $event) {
            $id = (int) $event->id;
            $path = "covers/events/{$id}.svg";
            $disk->put($path, $this->coverSvg((string) $event->title, $id));
            DB::table('events')->where('id', $id)->update(['cover_image' => $path]);
        }

        foreach (DB::table('posts')->get(['id', 'title']) as $post) {
            $id = (int) $post->id;
            $path = "images/posts/{$id}.svg";
            $disk->put($path, $this->coverSvg((string) $post->title, $id));
            DB::table('posts')->where('id', $id)->update(['image' => $path]);
        }
    }

    private function avatarSvg(string $label, int $seed): string
    {
        [$from, $to] = $this->palette[abs($seed) % count($this->palette)];
        $initial = $this->initial($label);
        $grad = 'av'.$seed;

        return <<<SVG
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="{$grad}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{$from}"/>
      <stop offset="1" stop-color="{$to}"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" fill="url(#{$grad})"/>
  <circle cx="128" cy="128" r="104" fill="rgba(255,255,255,0.14)"/>
  <text x="128" y="158" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-size="120" font-weight="700" fill="#ffffff">{$initial}</text>
</svg>
SVG;
    }

    private function logoSvg(string $label, int $seed): string
    {
        [$from, $to] = $this->palette[abs($seed + 3) % count($this->palette)];
        $initial = $this->initial($label);
        $grad = 'lg'.$seed;

        return <<<SVG
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="{$grad}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{$from}"/>
      <stop offset="1" stop-color="{$to}"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="56" fill="url(#{$grad})"/>
  <rect x="24" y="24" width="208" height="208" rx="40" fill="rgba(255,255,255,0.08)"/>
  <text x="128" y="158" text-anchor="middle" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-size="112" font-weight="800" fill="#ffffff">{$initial}</text>
</svg>
SVG;
    }

    private function coverSvg(string $label, int $seed): string
    {
        [$from, $to] = $this->palette[abs($seed + 6) % count($this->palette)];
        $title = $this->short($label, 42);
        $grad = 'cv'.$seed;

        return <<<SVG
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
  <defs>
    <linearGradient id="{$grad}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{$from}"/>
      <stop offset="1" stop-color="{$to}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="400" fill="url(#{$grad})"/>
  <circle cx="1040" cy="70" r="180" fill="rgba(255,255,255,0.10)"/>
  <circle cx="160" cy="360" r="220" fill="rgba(0,0,0,0.10)"/>
  <rect x="60" y="286" width="120" height="12" rx="6" fill="rgba(255,255,255,0.55)"/>
  <text x="60" y="250" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-size="52" font-weight="700" fill="#ffffff">{$title}</text>
</svg>
SVG;
    }

    private function initial(string $label): string
    {
        $label = trim($label);
        if ($label === '') {
            return 'E';
        }

        return htmlspecialchars(mb_strtoupper(mb_substr($label, 0, 1)), ENT_QUOTES | ENT_XML1, 'UTF-8');
    }

    private function short(string $label, int $limit): string
    {
        $label = trim(preg_replace('/\s+/u', ' ', $label) ?? '');
        if ($label === '') {
            return 'Eventify';
        }

        $text = mb_strlen($label) > $limit ? mb_substr($label, 0, $limit).'…' : $label;

        return htmlspecialchars($text, ENT_QUOTES | ENT_XML1, 'UTF-8');
    }
}