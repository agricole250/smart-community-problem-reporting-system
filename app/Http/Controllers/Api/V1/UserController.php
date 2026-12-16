<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreUserRequest;
use App\Http\Requests\Api\V1\UpdateUserRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Responses\ApiResponse;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = User::query()->with(['role', 'department'])->orderBy('id');

        if ($search = trim($request->string('search')->toString())) {
            $query->where(function ($users) use ($search) {
                $users->where('full_name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($request->filled('role')) {
            $query->whereHas('role', fn ($roles) => $roles->where('slug', $request->input('role')));
        }

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $users = $query->paginate(min(max($request->integer('per_page', 15), 1), 100))
            ->through(fn (User $user) => UserResource::make($user)->resolve());

        return $this->paginatedResponse($users, 'Users retrieved successfully.');
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $data = $request->validated();
        $this->validateRoleDepartment($data['role_id'], $data['department_id'] ?? null);

        $user = User::create($data)->load(['role', 'department']);

        return $this->successResponse(UserResource::make($user)->resolve(), 'User created successfully.', 201);
    }

    public function show(User $user): JsonResponse
    {
        return $this->successResponse(
            UserResource::make($user->load(['role', 'department']))->resolve(),
            'User retrieved successfully.'
        );
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $data = $request->validated();
        $roleId = $data['role_id'] ?? $user->role_id;
        $departmentId = array_key_exists('department_id', $data) ? $data['department_id'] : $user->department_id;
        $this->validateRoleDepartment($roleId, $departmentId);

        if ($request->user()->is($user) && (
            (array_key_exists('is_active', $data) && ! $data['is_active'])
            || ($roleId !== $user->role_id && Role::findOrFail($roleId)->slug !== 'administrator')
        )) {
            throw ValidationException::withMessages([
                'user' => ['You cannot deactivate your own account or remove your administrator role.'],
            ]);
        }

        $this->protectLastAdministrator($user, $roleId, $data['is_active'] ?? $user->is_active);
        $user->update($data);

        return $this->successResponse(
            UserResource::make($user->fresh(['role', 'department']))->resolve(),
            'User updated successfully.'
        );
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($request->user()->is($user)) {
            throw ValidationException::withMessages([
                'user' => ['You cannot deactivate your own account.'],
            ]);
        }

        $this->protectLastAdministrator($user, $user->role_id, false);
        $user->update(['is_active' => false]);
        $user->tokens()->delete();

        return $this->successResponse(null, 'User deactivated and access tokens revoked.');
    }

    private function validateRoleDepartment(int $roleId, ?int $departmentId): void
    {
        $role = Role::findOrFail($roleId);
        $departmentRole = in_array($role->slug, ['department_manager', 'department_staff'], true);

        if ($departmentRole && $departmentId === null) {
            throw ValidationException::withMessages([
                'department_id' => ['A department is required for department managers and staff.'],
            ]);
        }

        if (! $departmentRole && $departmentId !== null) {
            throw ValidationException::withMessages([
                'department_id' => ['Only department managers and staff may be assigned to a department.'],
            ]);
        }
    }

    private function protectLastAdministrator(User $user, int $nextRoleId, bool $willBeActive): void
    {
        $removingAdministrator = $user->hasRole('administrator')
            && ($user->role_id !== $nextRoleId || ! $willBeActive);

        if ($removingAdministrator && User::where('role_id', $user->role_id)->where('is_active', true)->count() <= 1) {
            throw ValidationException::withMessages([
                'user' => ['The last active administrator cannot be removed or deactivated.'],
            ]);
        }
    }
}
