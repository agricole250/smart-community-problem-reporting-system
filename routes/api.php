<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CategoryController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(function () {
    Route::get('/health', fn () => response()->json([
        'success' => true,
        'message' => 'Smart Community Problem Reporting System API is available.',
        'data' => ['status' => 'ok', 'version' => 'v1'],
    ]))->name('health');
    Route::get('/openapi.yaml', fn () => response()->file(
        base_path('docs/openapi.yaml'),
        ['Content-Type' => 'application/yaml; charset=UTF-8']
    ))->name('openapi');

    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:5,1');
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

    Route::get('/departments', [DepartmentController::class, 'index'])->name('departments.index');
    Route::get('/departments/{department}', [DepartmentController::class, 'show'])->name('departments.show');
    Route::get('/categories', [CategoryController::class, 'index'])->name('categories.index');
    Route::get('/categories/{category}', [CategoryController::class, 'show'])->name('categories.show');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/profile', [AuthController::class, 'profile']);
        Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
        Route::patch('/auth/profile', [AuthController::class, 'updateProfile']);
        Route::post('/auth/change-password', [AuthController::class, 'changePassword'])->middleware('throttle:5,1');

        Route::middleware('role:administrator')->group(function () {
            Route::get('/roles', [RoleController::class, 'index']);
            Route::get('/users', [UserController::class, 'index']);
            Route::post('/users', [UserController::class, 'store']);
            Route::get('/users/{user}', [UserController::class, 'show']);
            Route::put('/users/{user}', [UserController::class, 'update']);
            Route::patch('/users/{user}', [UserController::class, 'update']);
            Route::delete('/users/{user}', [UserController::class, 'destroy']);

            Route::post('/departments', [DepartmentController::class, 'store']);
            Route::put('/departments/{department}', [DepartmentController::class, 'update']);
            Route::patch('/departments/{department}', [DepartmentController::class, 'update']);
            Route::delete('/departments/{department}', [DepartmentController::class, 'destroy']);

            Route::post('/categories', [CategoryController::class, 'store']);
            Route::put('/categories/{category}', [CategoryController::class, 'update']);
            Route::patch('/categories/{category}', [CategoryController::class, 'update']);
            Route::delete('/categories/{category}', [CategoryController::class, 'destroy']);

            Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
            Route::get('/dashboard/categories', [DashboardController::class, 'categories']);
            Route::get('/dashboard/departments', [DashboardController::class, 'departments']);
            Route::get('/dashboard/statuses', [DashboardController::class, 'statuses']);
        });

        Route::get('/my-reports', [ReportController::class, 'myReports'])->middleware('role:citizen');
        Route::get('/department/reports', [ReportController::class, 'departmentReports'])
            ->middleware('role:department_manager,department_staff');
        Route::get('/reports', [ReportController::class, 'index']);
        Route::post('/reports', [ReportController::class, 'store'])->middleware('role:citizen');
        Route::get('/reports/{report}', [ReportController::class, 'show']);
        Route::put('/reports/{report}', [ReportController::class, 'update']);
        Route::patch('/reports/{report}', [ReportController::class, 'update']);
        Route::delete('/reports/{report}', [ReportController::class, 'destroy']);
        Route::post('/reports/{report}/assign', [ReportController::class, 'assign'])
            ->middleware('role:administrator,department_manager');
        Route::patch('/reports/{report}/status', [ReportController::class, 'updateStatus'])
            ->middleware('role:administrator,department_manager,department_staff');
        Route::post('/reports/{report}/reopen', [ReportController::class, 'reopen'])
            ->middleware('role:administrator,citizen,department_manager,department_staff');
        Route::get('/reports/{report}/images', [ReportController::class, 'images']);
        Route::post('/reports/{report}/images', [ReportController::class, 'uploadImage']);
        Route::get('/reports/{report}/images/{image}/download', [ReportController::class, 'downloadImage'])
            ->name('reports.images.download');
        Route::delete('/reports/{report}/images/{image}', [ReportController::class, 'destroyImage']);

        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
    });
});
