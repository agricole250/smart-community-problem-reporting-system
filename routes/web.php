<?php

use Illuminate\Support\Facades\Route;

Route::view('/api/docs', 'api-docs')->name('api.docs');

Route::get('/', fn () => response()->json([
    'name' => config('app.name'),
    'message' => 'Backend API service. See the versioned API and OpenAPI specification.',
    'api_base_url' => url('/api/v1'),
    'health_url' => url('/api/v1/health'),
    'openapi_url' => url('/api/v1/openapi.yaml'),
]));
