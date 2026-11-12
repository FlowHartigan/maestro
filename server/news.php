<?php
declare(strict_types=1);

function venueNews(string $venue): array {
    $row = query('SELECT * FROM venue_news WHERE venue = ?', [$venue])->fetch();
    if (!$row) throw new RuntimeException('Missing news row');
    $row['enabled'] = (bool)$row['enabled'];
    $row['version'] = (int)$row['version'];
    return $row;
}

function newsEditorState(string $venue): array {
    return ['news' => venueNews($venue), 'otherVersion' => venueNews($venue === 'pizza' ? 'casa' : 'pizza')['version']];
}

function saveNews(array $data): never {
    $venue = hoursVenue($data['venue'] ?? 'pizza');
    $old = venueNews($venue);
    $version = filter_var($data['version'] ?? null, FILTER_VALIDATE_INT);
    if ($version !== $old['version']) fail('L’actualité a été modifiée ailleurs. Rechargez la rubrique.', 409);
    $targets = [$venue => $version];
    if (array_key_exists('other_version', $data)) {
        $otherVenue = $venue === 'pizza' ? 'casa' : 'pizza';
        $otherVersion = filter_var($data['other_version'], FILTER_VALIDATE_INT);
        if ($otherVersion !== venueNews($otherVenue)['version']) fail('L’actualité de l’autre établissement a été modifiée. Rechargez la rubrique.', 409);
        $targets[$otherVenue] = $otherVersion;
        ksort($targets);
    }
    $values = [];
    foreach (['title' => 120, 'body' => 2000, 'image_alt' => 255, 'link_url' => 2048, 'link_label' => 60] as $field => $limit) {
        if (!is_string($data[$field] ?? null)) fail('Champ invalide : ' . $field, 422);
        $values[$field] = trim($data[$field]);
        if (mb_strlen($values[$field]) > $limit) fail('Champ trop long : ' . $field, 422);
    }
    if (!in_array($data['enabled'] ?? null, ['0', '1'], true)) fail('Visibilité invalide.', 422);
    $enabled = $data['enabled'] === '1';
    $url = $values['link_url'];
    if ($url !== '' && (!filter_var($url, FILTER_VALIDATE_URL) || !in_array(strtolower(parse_url($url, PHP_URL_SCHEME) ?? ''), ['http', 'https'], true))) fail('Lien : indiquez une URL complète HTTP ou HTTPS.', 422);
    if (($url === '') !== ($values['link_label'] === '')) fail('Renseignez ensemble le lien et le texte du bouton.', 422);
    $hasUpload = isset($_FILES['photo']) && $_FILES['photo']['error'] !== UPLOAD_ERR_NO_FILE;
    $remove = ($data['remove_image'] ?? '0') === '1';
    if ($remove && $hasUpload) fail('Choisissez le remplacement ou le retrait de l’image.', 422);
    $hasImage = $hasUpload || (!$remove && $old['image']);
    if ($hasImage && $values['image_alt'] === '') fail('Décrivez l’image pour les personnes qui ne peuvent pas la voir.', 422);
    if ($enabled && ($values['title'] === '' || ($values['body'] === '' && !$hasImage))) fail('Pour afficher l’actualité, renseignez un titre et un texte ou une image.', 422);
    $photo = uploadPhoto(1600);
    $image = $remove ? null : ($photo ?? $old['image']);
    try {
        db()->beginTransaction();
        foreach ($targets as $target => $targetVersion) {
            $statement = query('UPDATE venue_news SET enabled=?, title=?, body=?, image=?, image_alt=?, link_url=?, link_label=?, version=version+1 WHERE venue=? AND version=?', [(int)$enabled, $values['title'], $values['body'], $image, $values['image_alt'], $url, $values['link_label'], $target, $targetVersion]);
            if ($statement->rowCount() !== 1) {
                db()->rollBack();
                if ($photo) @unlink(config()['upload_dir'] . '/' . basename($photo));
                fail('Une actualité a été modifiée ailleurs. Rechargez la rubrique.', 409);
            }
        }
        $result = newsEditorState($venue);
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        if ($photo) @unlink(config()['upload_dir'] . '/' . basename($photo));
        throw $e;
    }
    respond($result);
}

function newsHTML(array $news): string {
    if (!$news['enabled']) return '';
    $image = '';
    if ($news['image']) {
        if (!preg_match('~^uploads/[a-f0-9]{40}\.webp$~D', $news['image'])) throw new RuntimeException('Invalid news image');
        $image = '<img class="news-image" src="' . escape($news['image']) . '" alt="' . escape($news['image_alt']) . '" loading="lazy" decoding="async" />';
    }
    $link = '';
    if ($news['link_url'] !== '' && filter_var($news['link_url'], FILTER_VALIDATE_URL) && in_array(strtolower(parse_url($news['link_url'], PHP_URL_SCHEME) ?? ''), ['http', 'https'], true)) {
        $link = '<a class="button news-link" href="' . escape($news['link_url']) . '">' . escape($news['link_label']) . '</a>';
    }
    return '<section class="news-section" aria-labelledby="news-title"><div class="container news-layout' . ($image ? '' : ' news-text-only') . '">' . $image . '<div class="news-copy"><h2 id="news-title">' . escape($news['title']) . '</h2><p class="news-body">' . escape($news['body']) . '</p>' . $link . '</div></div></section>';
}
