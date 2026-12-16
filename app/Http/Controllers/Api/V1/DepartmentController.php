<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreDepartmentRequest;
use App\Http\Resources\Api\V1\DepartmentResource;
use App\Http\Responses\ApiResponse;
use App\Models\Department;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DepartmentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Department::query()->withCount('categories')->orderBy('name');

        if (! $request->user()?->hasRole('administrator')) {
            $query->where('is_active', true);
        } elseif (! $request->boolean('include_inactive')) {
            $query->where('is_active', true);
        }

        $departments = $query->paginate(min(max($request->integer('per_page', 15), 1), 100))
            ->through(fn (Department $department) => DepartmentResource::make($department)->resolve());

        return $this->paginatedResponse($departments, 'Departments retrieved successfully.');
    }

    public function store(StoreDepartmentRequest $request): JsonResponse
    {
        $department = Department::create($request->validated());

        return $this->successResponse(
            DepartmentResource::make($department)->resolve(),
            'Department created successfully.',
            201
        );
    }

    public function show(Request $request, Department $department): JsonResponse
    {
        abort_if(! $department->is_active && ! $request->user()?->hasRole('administrator'), 404);
        $department->loadCount('categories');

        return $this->successResponse(
            DepartmentResource::make($department)->resolve(),
            'Department retrieved successfully.'
        );
    }

    public function update(StoreDepartmentRequest $request, Department $department): JsonResponse
    {
        $wasActive = $department->is_active;
        $department->update($request->validated());

        if ($wasActive && ! $department->is_active) {
            $department->categories()->update(['is_active' => false]);
        }

        return $this->successResponse(
            DepartmentResource::make($department->fresh()->loadCount('categories'))->resolve(),
            'Department updated successfully.'
        );
    }

    public function destroy(Department $department): JsonResponse
    {
        DB::transaction(function () use ($department) {
            $department->update(['is_active' => false]);
            $department->categories()->update(['is_active' => false]);
        });

        return $this->successResponse(
            DepartmentResource::make($department->fresh()->loadCount('categories'))->resolve(),
            'Department deactivated successfully.'
        );
    }
}
