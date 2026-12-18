<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class OverrideMoveBookingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'room_slot_ids' => ['required', 'array', 'min:1', 'max:14'],
            'room_slot_ids.*' => ['integer', 'exists:room_slots,id'],
            'alasan' => ['required', 'string', 'max:2000'],
        ];
    }
}
