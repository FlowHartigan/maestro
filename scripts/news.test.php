<?php
declare(strict_types=1);
require $argv[1] . '/news.php';
function escape(string $value): string { return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function check(bool $value): void { if (!$value) throw new RuntimeException('News rendering assertion failed'); }
$news = ['enabled' => false, 'title' => '<script>test</script>', 'body' => "Bonjour\nMaestro", 'image' => null, 'image_alt' => '', 'link_url' => '', 'link_label' => ''];
check(newsHTML($news) === '');
$news['enabled'] = true;
$html = newsHTML($news);
check(str_contains($html, 'news-text-only'));
check(str_contains($html, '&lt;script&gt;'));
check(!str_contains($html, '<img') && !str_contains($html, '<a '));
$news['link_url'] = 'javascript:alert(1)';
check(!str_contains(newsHTML($news), '<a '));
$news['link_url'] = 'https://example.com/?a=1&b=2';
$news['link_label'] = 'Découvrir';
$news['image'] = 'uploads/' . str_repeat('a', 40) . '.webp';
$news['image_alt'] = 'Une pizza';
$html = newsHTML($news);
check(str_contains($html, 'a=1&amp;b=2'));
check(str_contains($html, 'alt="Une pizza"'));
check(!str_contains($html, 'news-text-only'));
echo "News rendering checks passed\n";
