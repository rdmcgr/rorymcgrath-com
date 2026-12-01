<?php
// Edit prompts/options here. Correct answers stay on the server.
return [
    ['id' => 'activity', 'type' => 'choice', 'prompt' => 'Dummy question: Which activity would Rory choose for a free afternoon?',
        'options' => ['hike' => 'Go for a hike', 'bake' => 'Bake a cake', 'dance' => 'Take a dance class'], 'answer' => 'hike'],
    ['id' => 'drink', 'type' => 'choice', 'prompt' => 'Dummy question: What is Rory’s go-to morning drink?',
        'options' => ['coffee' => 'Coffee', 'tea' => 'Tea', 'juice' => 'Orange juice'], 'answer' => 'coffee'],
    ['id' => 'match', 'type' => 'matching', 'prompt' => 'Dummy matching: Match each interest to its companion.',
        'items' => ['travel' => 'Travel', 'reading' => 'Reading', 'football' => 'Football'],
        'options' => ['book' => 'A good book', 'map' => 'A map', 'team' => 'A favorite team'],
        'answer' => ['travel' => 'map', 'reading' => 'book', 'football' => 'team']],
];
