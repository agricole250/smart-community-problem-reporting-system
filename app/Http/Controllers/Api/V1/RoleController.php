<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\Role;
use Illuminate\Http\JsonResponse;

class RoleController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $roles = Role::query()->orderBy('id')->get(['id', 'slug', 'name', 'description']);

        return $this->successResponse($roles, 'Roles retrieved successfully.');
    }
}
