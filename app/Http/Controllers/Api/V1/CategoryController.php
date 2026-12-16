<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreCategoryRequest;
use App\Http\Resources\Api\V1\CategoryResource;
use App\Http\Responses\ApiResponse;
use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Category::query()->with('department')->orderBy('name');

        if (! $request->user()?->hasRole('administrator') || ! $request->boolean('include_inactive')) {
            $query->where('is_active', true)->whereHas('department', fn ($department) => $department->where('is_active', true));
        }

        $categories = $query->paginate(min(max($request->integer('per_page', 15), 1), 100))
            ->through(fn (Category $category) => CategoryResource::make($category)->resolve());

        return $this->paginatedResponse($categories, 'Categories retrieved successfully.');
    }

    public function store(StoreCategoryRequest $request): JsonResponse
    {
        $category = Category::create($request->validated())->load('department');

        return $this->successResponse(CategoryResource::make($category)->resolve(), 'Category created successfully.', 201);
    }

    public function show(Request $request, Category $category): JsonResponse
    {
        abort_if(
            (! $category->is_active || ! $category->department->is_active)
            && ! $request->user()?->hasRole('administrator'),
            404
        );

        return $this->successResponse(
            CategoryResource::make($category->load('department'))->resolve(),
            'Category retrieved successfully.'
        );
    }

    public function update(StoreCategoryRequest $request, Category $category): JsonResponse
    {
        $category->update($request->validated());

        return $this->successResponse(
            CategoryResource::make($category->fresh()->load('department'))->resolve(),
            'Category updated successfully.'
        );
    }

    public function destroy(Category $category): JsonResponse
    {
        $category->update(['is_active' => false]);

        return $this->successResponse(
            CategoryResource::make($category->fresh()->load('department'))->resolve(),
            'Category deactivated successfully.'
        );
    }
}
